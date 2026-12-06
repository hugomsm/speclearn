import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createBuiltInAdapterRegistry } from "../adapters/index.js";
import { ensureProjectConfig, readProjectConfig } from "../config.js";

const COURSE_SCHEMA_FILE = "course-spec.v1.schema.json";
const NOTES_IGNORE_START = "# SpecLearn managed notes:start";
const NOTES_IGNORE_END = "# SpecLearn managed notes:end";

export interface InitOptions {
  projectRoot: string;
  agents: string[];
}

async function readCourseSchema(): Promise<string> {
  const moduleDirectory = dirname(fileURLToPath(import.meta.url));
  // Source tests and the bundled package place this module at different depths.
  const schemaPaths = [
    resolve(moduleDirectory, "../../schemas", COURSE_SCHEMA_FILE),
    resolve(moduleDirectory, "../schemas", COURSE_SCHEMA_FILE),
  ];

  for (const schemaPath of schemaPaths) {
    try {
      return await readFile(schemaPath, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
    }
  }

  throw new Error(`Unable to locate the packaged COURSE-SPEC schema: ${COURSE_SCHEMA_FILE}`);
}

export async function initializeWorkspace(options: InitOptions): Promise<void> {
  const root = options.projectRoot;
  const courseSchema = await readCourseSchema();
  await Promise.all([
    mkdir(join(root, ".speclearn", "specs"), { recursive: true }),
    mkdir(join(root, ".speclearn", "state"), { recursive: true }),
    mkdir(join(root, ".speclearn", "scratchpad"), { recursive: true }),
  ]);
  await writeFile(join(root, ".speclearn", COURSE_SCHEMA_FILE), courseSchema, "utf8");
  await ensureProjectConfig(root);

  const configPath = join(root, ".speclearn", "config.yaml");
  try {
    await readFile(configPath, "utf8");
  } catch {
    await writeFile(configPath, "schema_version: \"1.0\"\nagents: []\n", "utf8");
  }

  const gitignorePath = join(root, ".gitignore");
  let gitignore = "";
  try {
    gitignore = await readFile(gitignorePath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }

  const entries = [".speclearn/state/", ".speclearn/scratchpad/"];
  for (const entry of entries) {
    if (!gitignore.split(/\r?\n/).includes(entry)) {
      gitignore = `${gitignore}${gitignore.length > 0 && !gitignore.endsWith("\n") ? "\n" : ""}${entry}\n`;
    }
  }
  await writeFile(gitignorePath, gitignore, "utf8");
  const projectConfig = await readProjectConfig(root);
  await syncNotesGitIgnore(root, projectConfig.track_notes ?? false);

  const registry = createBuiltInAdapterRegistry();
  for (const agent of options.agents) {
    const adapter = registry.get(agent);
    if (!adapter) {
      throw new Error(`Unsupported agent: ${agent}`);
    }
    await adapter.apply(root);
  }
}

export async function syncNotesGitIgnore(
  projectRoot: string,
  trackNotes: boolean,
): Promise<void> {
  const gitignorePath = join(projectRoot, ".gitignore");
  let source = "";
  try {
    source = await readFile(gitignorePath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }

  const newline = source.includes("\r\n") ? "\r\n" : "\n";
  const lines = source.split(/\r?\n/);
  const startIndices = lines
    .map((line, index) => line === NOTES_IGNORE_START ? index : -1)
    .filter((index) => index >= 0);
  const endIndices = lines
    .map((line, index) => line === NOTES_IGNORE_END ? index : -1)
    .filter((index) => index >= 0);

  if (
    startIndices.length !== endIndices.length ||
    startIndices.length > 1 ||
    (startIndices.length === 1 && startIndices[0]! >= endIndices[0]!)
  ) {
    throw new Error("Unable to update SpecLearn note ignore rule: managed markers are unbalanced.");
  }

  let updatedLines = lines;
  if (trackNotes && startIndices.length === 1) {
    updatedLines = lines.filter(
      (_line, index) => index < startIndices[0]! || index > endIndices[0]!,
    );
  } else if (!trackNotes && startIndices.length === 0) {
    const append = [NOTES_IGNORE_START, ".speclearn/notes/", NOTES_IGNORE_END];
    const existing = lines.length === 1 && lines[0] === "" ? [] : lines;
    updatedLines = [
      ...existing,
      ...(existing.length > 0 && existing[existing.length - 1] !== "" ? [""] : []),
      ...append,
      "",
    ];
  } else {
    return;
  }

  await writeFile(gitignorePath, updatedLines.join(newline), "utf8");
}

export function parseAgentIds(value: string): string[] {
  const supported = new Set(["claude", "copilot", "antigravity", "cursor", "generic"]);
  const ids = value
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0);

  const unsupported = ids.filter((id) => !supported.has(id));
  if (unsupported.length > 0) {
    throw new Error(`Unsupported agent(s): ${unsupported.join(", ")}. Supported agents: claude, copilot, antigravity, cursor, generic`);
  }

  return [...new Set(ids)];
}

async function directoryExists(targetPath: string): Promise<boolean> {
  try {
    const s = await stat(targetPath);
    return s.isDirectory();
  } catch {
    return false;
  }
}

export async function detectWorkspaceAgents(projectRoot: string): Promise<string[]> {
  const detected: string[] = [];
  const checks: Array<{ dir: string; id: string }> = [
    { dir: ".claude", id: "claude" },
    { dir: ".github", id: "copilot" },
    { dir: ".gemini", id: "antigravity" },
    { dir: ".cursor", id: "cursor" },
    { dir: ".agents", id: "generic" },
  ];

  for (const check of checks) {
    if (await directoryExists(join(projectRoot, check.dir))) {
      detected.push(check.id);
    }
  }

  return detected;
}
