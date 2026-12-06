import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { detectWorkspaceAgents, initializeWorkspace, parseAgentIds } from "../src/init/initialize.js";

describe("SpecLearn workspace initialization", () => {
  it("creates required directories and config without losing existing content", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-init-"));
    const keepFile = join(root, ".speclearn", "specs", "keep.md");
    const schemaFile = join(root, ".speclearn", "course-spec.v1.schema.json");

    try {
      await initializeWorkspace({ projectRoot: root, agents: ["claude"] });
      await writeFile(keepFile, "keep me", "utf8");
      await writeFile(schemaFile, "{}\n", "utf8");
      await initializeWorkspace({ projectRoot: root, agents: ["claude"] });

      await expect(stat(join(root, ".speclearn", "specs"))).resolves.toBeDefined();
      await expect(stat(join(root, ".speclearn", "state"))).resolves.toBeDefined();
      await expect(stat(join(root, ".speclearn", "scratchpad"))).resolves.toBeDefined();
      await expect(readFile(keepFile, "utf8")).resolves.toBe("keep me");
      await expect(readFile(join(root, ".speclearn", "config.yaml"), "utf8")).resolves.toContain("schema_version");
      await expect(
        readFile(join(root, ".speclearn", "config.json"), "utf8"),
      ).resolves.toContain('"course_intro": "new-course"');
      await expect(
        readFile(schemaFile, "utf8"),
      ).resolves.toBe(await readFile(join(process.cwd(), "schemas", "course-spec.v1.schema.json"), "utf8"));
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("preserves JSON preferences and adds missing configuration defaults", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-init-config-"));
    const configPath = join(root, ".speclearn", "config.json");
    try {
      await mkdir(join(root, ".speclearn"), { recursive: true });
      await writeFile(configPath, JSON.stringify({ custom_setting: true }), "utf8");

      await initializeWorkspace({ projectRoot: root, agents: [] });

      const config = JSON.parse(await readFile(configPath, "utf8")) as Record<string, unknown>;
      expect(config).toEqual({
        custom_setting: true,
        course_intro: "new-course",
        auto_recap: true,
        track_notes: false,
      });

      await writeFile(configPath, JSON.stringify({ custom_setting: true, course_intro: "never" }), "utf8");
      await initializeWorkspace({ projectRoot: root, agents: [] });
      expect(JSON.parse(await readFile(configPath, "utf8"))).toEqual({
        custom_setting: true,
        course_intro: "never",
        auto_recap: true,
        track_notes: false,
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("reports malformed or invalid course introduction configuration without replacing it", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-init-invalid-config-"));
    const configPath = join(root, ".speclearn", "config.json");
    try {
      await mkdir(join(root, ".speclearn"), { recursive: true });
      for (const source of ["{", '{"course_intro":"sometimes"}']) {
        await writeFile(configPath, source, "utf8");
        await expect(initializeWorkspace({ projectRoot: root, agents: [] })).rejects.toThrow(
          "Invalid .speclearn/config.json",
        );
        await expect(readFile(configPath, "utf8")).resolves.toBe(source);
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("updates gitignore idempotently", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-gitignore-"));

    try {
      await initializeWorkspace({ projectRoot: root, agents: [] });
      await initializeWorkspace({ projectRoot: root, agents: [] });

      const gitignore = await readFile(join(root, ".gitignore"), "utf8");
      expect(gitignore.split(/\r?\n/).filter((line) => line === ".speclearn/state/")).toHaveLength(1);
      expect(gitignore.split(/\r?\n/).filter((line) => line === ".speclearn/scratchpad/")).toHaveLength(1);
      expect(gitignore.split(/\r?\n/).filter((line) => line === ".speclearn/notes/")).toHaveLength(1);
      expect(gitignore).not.toContain(".speclearn/specs/");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("toggles only the managed notes ignore block and preserves user rules", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-notes-gitignore-"));
    const configPath = join(root, ".speclearn", "config.json");
    const userRules = "user-pattern\n.speclearn/notes/user-only\n";
    try {
      await writeFile(join(root, ".gitignore"), userRules, "utf8");
      await initializeWorkspace({ projectRoot: root, agents: [] });

      let gitignore = await readFile(join(root, ".gitignore"), "utf8");
      expect(gitignore).toContain(userRules);
      expect(gitignore).toContain("# SpecLearn managed notes:start\n.speclearn/notes/\n# SpecLearn managed notes:end");

      await writeFile(configPath, JSON.stringify({ track_notes: true }), "utf8");
      await initializeWorkspace({ projectRoot: root, agents: [] });
      gitignore = await readFile(join(root, ".gitignore"), "utf8");
      expect(gitignore).toContain(userRules);
      expect(gitignore).not.toContain("# SpecLearn managed notes:start");
      expect(gitignore).not.toContain(".speclearn/notes/\n");

      await writeFile(configPath, JSON.stringify({ track_notes: false }), "utf8");
      await initializeWorkspace({ projectRoot: root, agents: [] });
      await initializeWorkspace({ projectRoot: root, agents: [] });
      gitignore = await readFile(join(root, ".gitignore"), "utf8");
      expect(gitignore.split(/\r?\n/).filter((line) => line === ".speclearn/notes/")).toHaveLength(1);
      expect(gitignore.split(/\r?\n/).filter((line) => line === "# SpecLearn managed notes:start")).toHaveLength(1);
      expect(gitignore).toContain(userRules);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("parses and validates agent identifiers", () => {
    expect(parseAgentIds("claude,copilot,antigravity,cursor,generic,claude")).toEqual([
      "claude",
      "copilot",
      "antigravity",
      "cursor",
      "generic",
    ]);
    expect(() => parseAgentIds("claude,unknown")).toThrow("Unsupported agent(s): unknown");
  });

  it("detects present and absent agent directories in workspace", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-detect-"));

    try {
      expect(await detectWorkspaceAgents(root)).toEqual([]);

      await mkdir(join(root, ".claude"), { recursive: true });
      await mkdir(join(root, ".cursor"), { recursive: true });
      await mkdir(join(root, ".agents"), { recursive: true });

      const detected = await detectWorkspaceAgents(root);
      expect(detected).toEqual(["claude", "cursor", "generic"]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
