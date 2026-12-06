import { execFile as execFileCallback } from "node:child_process";
import { createHash } from "node:crypto";
import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { promisify } from "node:util";
import { loadSpec } from "../parser/load-spec.js";
import { discoverCourseFiles, lintCourseFile } from "../lint/static.js";
import { readAllProgress, type ProgressModule } from "../state/progress.js";
import type { CourseSpec } from "../schema/course-spec.js";

const execFile = promisify(execFileCallback);
const MAX_PACKAGE_BYTES = 20 * 1024 * 1024;
const MAX_PACKAGE_FILES = 1000;
const COURSE_FILE_PATTERN = /\.(?:course\.)?md$|\.ya?ml$/i;
const EXCLUDED_SEGMENTS = new Set([
  ".git",
  ".hg",
  ".svn",
  "node_modules",
  "vendor",
  ".speclearn",
]);

interface PackageFile {
  path: string;
  contents: Uint8Array;
}

interface ResolvedPackage {
  files: PackageFile[];
}

export interface CourseListEntry {
  id: string;
  title?: string;
  status: "not_started" | "in_progress" | "completed";
  completed: number;
  skipped: number;
  total: number;
  error?: string;
}

function isWithin(root: string, target: string): boolean {
  const path = relative(root, target);
  return path !== "" && path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}

function validatePackagePath(path: string): string {
  const normalized = path.replace(/\\/g, "/");
  const segments = normalized.split("/");
  if (
    normalized.startsWith("/") ||
    /^[a-zA-Z]:/.test(normalized) ||
    [...normalized].some((character) => character.charCodeAt(0) < 32) ||
    segments.some(
      (segment) =>
        segment === "." ||
        segment === ".." ||
        segment === "" ||
        segment.includes(":") ||
        /[. ]$/.test(segment) ||
        /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(segment),
    )
  ) {
    throw new Error(`Unsafe package path: ${path}`);
  }
  return normalized;
}

async function ensureSpecRoot(projectRoot: string): Promise<string> {
  const projectInfo = await lstat(projectRoot);
  if (!projectInfo.isDirectory()) throw new Error(`Project root is not a directory: ${projectRoot}`);
  let current = projectRoot;
  for (const segment of [".speclearn", "specs"]) {
    current = join(current, segment);
    const info = await lstat(current).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return undefined;
      throw error;
    });
    if (info) {
      if (info.isSymbolicLink() || !info.isDirectory()) {
        throw new Error(`Course installation path must be a regular directory: ${current}`);
      }
    } else {
      await mkdir(current);
    }
  }
  return current;
}

function enforcePackageLimits(files: PackageFile[]): void {
  if (files.length > MAX_PACKAGE_FILES) {
    throw new Error(`Course package exceeds the ${MAX_PACKAGE_FILES}-file safety limit.`);
  }
  const size = files.reduce((total, file) => total + file.contents.byteLength, 0);
  if (size > MAX_PACKAGE_BYTES) {
    throw new Error(`Course package exceeds the ${MAX_PACKAGE_BYTES / (1024 * 1024)} MB safety limit.`);
  }
}

async function collectLocalFiles(root: string, selectedPath: string): Promise<PackageFile[]> {
  const rootRealPath = resolve(root);
  const selectedRealPath = resolve(selectedPath);
  if (!isWithin(rootRealPath, selectedRealPath) && selectedRealPath !== rootRealPath) {
    throw new Error(`Source path escapes the selected package: ${selectedPath}`);
  }
  const selectedInfo = await lstat(selectedRealPath);
  if (selectedInfo.isSymbolicLink()) {
    throw new Error(`Symbolic links are not allowed in course packages: ${selectedPath}`);
  }
  const files: PackageFile[] = [];
  let totalBytes = 0;
  async function visit(path: string): Promise<void> {
    const info = await lstat(path);
    if (info.isSymbolicLink()) {
      throw new Error(`Symbolic links are not allowed in course packages: ${path}`);
    }
    if (info.isDirectory()) {
      for (const entry of await readdir(path, { withFileTypes: true })) {
        if (EXCLUDED_SEGMENTS.has(entry.name)) continue;
        const child = join(path, entry.name);
        const childInfo = await lstat(child);
        if (childInfo.isSymbolicLink()) {
          throw new Error(`Symbolic links are not allowed in course packages: ${child}`);
        }
        if (childInfo.isDirectory()) await visit(child);
        else if (childInfo.isFile()) await addFile(child);
        else throw new Error(`Unsupported filesystem entry in course package: ${child}`);
      }
      return;
    }
    if (!info.isFile()) throw new Error(`Course source is not a regular file: ${path}`);
    await addFile(path);
  }
  async function addFile(path: string): Promise<void> {
    const packagePath = validatePackagePath(
      selectedInfo.isDirectory()
        ? relative(selectedRealPath, path)
        : path.split(/[\\/]/).pop()!,
    );
    const contents = await readFile(path);
    totalBytes += contents.byteLength;
    if (files.length >= MAX_PACKAGE_FILES || totalBytes > MAX_PACKAGE_BYTES) {
      throw new Error("Course package exceeds the configured file or size safety limit.");
    }
    files.push({ path: packagePath, contents });
  }
  await visit(selectedRealPath);
  return files;
}

function fileNameFromUrl(url: URL): string {
  const name = url.pathname.split("/").filter(Boolean).pop() ?? "COURSE-SPEC.md";
  return COURSE_FILE_PATTERN.test(name) ? name : "COURSE-SPEC.md";
}

async function fetchHttps(url: string, fetcher: typeof fetch): Promise<Response> {
  let current = new URL(url);
  for (let redirects = 0; redirects < 5; redirects += 1) {
    if (current.protocol !== "https:" || current.username || current.password) {
      throw new Error("Course sources must use HTTPS and must not contain embedded credentials.");
    }
    const response = await fetcher(current, {
      redirect: "manual",
      headers: { "user-agent": "speclearn" },
      signal: AbortSignal.timeout(30_000),
    });
    if (response.status < 300 || response.status >= 400) {
      if (!response.ok) throw new Error(`Course source request failed (${response.status} ${response.statusText}).`);
      return response;
    }
    const location = response.headers.get("location");
    if (!location) throw new Error("Course source returned a redirect without a Location header.");
    current = new URL(location, current);
  }
  throw new Error("Course source exceeded the redirect limit.");
}

async function readResponseBytes(response: Response, maxBytes = MAX_PACKAGE_BYTES): Promise<Uint8Array> {
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error(`Course source response exceeds the ${maxBytes / (1024 * 1024)} MB safety limit.`);
    }
    chunks.push(value);
  }
  const contents = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    contents.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return contents;
}

interface GitHubSource {
  owner: string;
  repository: string;
  ref?: string;
  path: string;
  kind: "file" | "directory" | "repository";
}

function parseGitHubSource(source: string): GitHubSource | undefined {
  if (source.startsWith("github:")) {
    const parts = source.slice("github:".length).split("/").filter(Boolean);
    if (parts.length < 2) throw new Error("Use github:<owner>/<repository>[/path/to/course].");
    return {
      owner: parts[0]!,
      repository: parts[1]!,
      path: parts.slice(2).join("/"),
      kind: parts.length > 2 && COURSE_FILE_PATTERN.test(parts[parts.length - 1]!) ? "file" : parts.length > 2 ? "directory" : "repository",
    };
  }
  let url: URL;
  try {
    url = new URL(source);
  } catch {
    return undefined;
  }
  if (url.hostname !== "github.com") return undefined;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length < 2) throw new Error("GitHub source URL must identify a repository.");
  const [owner, repository] = parts;
  if (parts[2] === "blob" || parts[2] === "tree") {
    const marker = parts[2];
    if (parts.length < 5) throw new Error("GitHub file or directory URLs must include a branch and path.");
    return {
      owner: owner!,
      repository: repository!.replace(/\.git$/, ""),
      ref: parts[3]!,
      path: parts.slice(4).join("/"),
      kind: marker === "blob" ? "file" : "directory",
    };
  }
  return {
    owner: owner!,
    repository: repository!.replace(/\.git$/, ""),
    path: "",
    kind: "repository",
  };
}

async function githubFiles(
  source: GitHubSource,
  fetcher: typeof fetch,
): Promise<PackageFile[]> {
  const apiBase = `https://api.github.com/repos/${encodeURIComponent(source.owner)}/${encodeURIComponent(source.repository)}/contents`;
  const files: PackageFile[] = [];
  async function visit(path: string): Promise<void> {
    const query = source.ref ? `?${new URLSearchParams({ ref: source.ref })}` : "";
    const url = `${apiBase}${path ? `/${path.split("/").map(encodeURIComponent).join("/")}` : ""}${query}`;
    const response = await fetchHttps(url, fetcher);
    const body: unknown = JSON.parse(new TextDecoder().decode(await readResponseBytes(response)));
    const entries = Array.isArray(body) ? body : [body];
    for (const value of entries) {
      if (typeof value !== "object" || value === null || !("type" in value) || !("path" in value)) {
        throw new Error("GitHub returned an unexpected course package listing.");
      }
      const entry = value as { type: string; path: string; download_url?: string | null };
      if (entry.type === "dir") {
        await visit(entry.path);
      } else if (entry.type === "file") {
        if (entry.path.split("/").some((segment) => EXCLUDED_SEGMENTS.has(segment))) continue;
        if (source.path && !entry.path.startsWith(`${source.path}/`)) {
          throw new Error(`GitHub returned a path outside the selected package: ${entry.path}`);
        }
        const packagePath = source.path
          ? entry.path.slice(source.path.length + 1)
          : entry.path;
        if (!packagePath || packagePath.startsWith("../")) {
          throw new Error(`GitHub package path escapes its selected directory: ${entry.path}`);
        }
        validatePackagePath(packagePath);
        if (!entry.download_url) throw new Error(`GitHub did not provide a download URL for ${entry.path}.`);
        const fileResponse = await fetchHttps(entry.download_url, fetcher);
        const contents = await readResponseBytes(fileResponse);
        files.push({ path: packagePath, contents });
        enforcePackageLimits(files);
      } else if (entry.type === "symlink" || entry.type === "submodule") {
        throw new Error(`GitHub course packages cannot contain symlinks or submodules: ${entry.path}`);
      }
    }
  }
  if (source.kind === "file") {
    const query = source.ref ? `?${new URLSearchParams({ ref: source.ref })}` : "";
    const response = await fetchHttps(
      `${apiBase}/${source.path.split("/").map(encodeURIComponent).join("/")}${query}`,
      fetcher,
    );
    const entry: unknown = JSON.parse(new TextDecoder().decode(await readResponseBytes(response)));
    if (
      typeof entry !== "object" ||
      entry === null ||
      !("type" in entry) ||
      entry.type !== "file" ||
      !("download_url" in entry) ||
      typeof entry.download_url !== "string"
    ) {
      throw new Error("GitHub source URL did not resolve to a regular course file.");
    }
    const content = await fetchHttps(entry.download_url, fetcher);
    return [{
      path: source.path.split("/").pop()!,
      contents: await readResponseBytes(content),
    }];
  }
  await visit(source.path);
  return files;
}

async function gitRepositoryFiles(source: string, tempRoot: string): Promise<PackageFile[]> {
  const url = new URL(source);
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error("Git repository sources must use HTTPS without embedded credentials.");
  }
  const repositoryPath = join(tempRoot, "repository");
  await mkdir(repositoryPath, { recursive: true });
  await execFile(
    "git",
    [
      "clone",
      "--depth",
      "1",
      "--filter=blob:limit=20m",
      "--no-recurse-submodules",
      "--no-checkout",
      source,
      repositoryPath,
    ],
    { windowsHide: true, timeout: 60_000, maxBuffer: 1024 * 1024 },
  );
  const { stdout } = await execFile("git", ["ls-tree", "-r", "-z", "--full-tree", "HEAD"], {
    cwd: repositoryPath,
    windowsHide: true,
    maxBuffer: 4 * 1024 * 1024,
  });
  const files: PackageFile[] = [];
  for (const item of stdout.split("\0").filter(Boolean)) {
    const separatorIndex = item.indexOf("\t");
    if (separatorIndex < 0) continue;
    const [mode, type, objectId] = item.slice(0, separatorIndex).split(" ");
    const rawPath = item.slice(separatorIndex + 1);
    if (rawPath.split("/").some((segment) => EXCLUDED_SEGMENTS.has(segment))) continue;
    const path = validatePackagePath(rawPath);
    if (mode === "120000" || type !== "blob") {
      throw new Error(`Git repository packages cannot contain symlinks or submodules: ${path}`);
    }
    if (files.length >= MAX_PACKAGE_FILES) {
      throw new Error(`Course package exceeds the ${MAX_PACKAGE_FILES}-file safety limit.`);
    }

    const { stdout: content } = await execFile("git", ["cat-file", "blob", objectId!], {
      cwd: repositoryPath,
      encoding: "buffer",
      windowsHide: true,
      maxBuffer: MAX_PACKAGE_BYTES,
    });
    const contents = new Uint8Array(content as unknown as Buffer);
    files.push({ path, contents });
    enforcePackageLimits(files);
  }
  return files;
}

async function resolveSource(
  projectRoot: string,
  source: string,
  tempRoot: string,
  fetcher: typeof fetch,
): Promise<ResolvedPackage> {
  if (/^https?:/i.test(source)) {
    const url = new URL(source);
    if (url.protocol !== "https:") throw new Error("Course sources must use HTTPS.");
    if (url.hostname === "raw.githubusercontent.com") {
      const response = await fetchHttps(url.toString(), fetcher);
      return { files: [{ path: fileNameFromUrl(url), contents: await readResponseBytes(response) }] };
    }
    const github = parseGitHubSource(source);
    if (github) return { files: await githubFiles(github, fetcher) };
    if (url.pathname.endsWith(".git")) return { files: await gitRepositoryFiles(source, tempRoot) };
    const response = await fetchHttps(url.toString(), fetcher);
    return { files: [{ path: fileNameFromUrl(url), contents: await readResponseBytes(response) }] };
  }
  if (source.startsWith("github:")) {
    const github = parseGitHubSource(source);
    if (!github) throw new Error(`Unsupported GitHub course source: ${source}`);
    return { files: await githubFiles(github, fetcher) };
  }
  const localPath = resolve(projectRoot, source);
  const info = await stat(localPath).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") throw new Error(`Course source does not exist: ${source}`);
    throw error;
  });
  if (info.isDirectory()) return { files: await collectLocalFiles(localPath, localPath) };
  if (!info.isFile()) throw new Error(`Course source must be a regular file or directory: ${source}`);
  const contents = await readFile(localPath);
  return { files: [{ path: validatePackagePath(localPath.split(/[\\/]/).pop()!), contents }] };
}

function packageSlug(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/g, "-");
}

function isTemporarySpecPath(specsRoot: string, file: string): boolean {
  return relative(specsRoot, file)
    .split(sep)
    .some((segment) => segment.startsWith(".stage-") || segment.startsWith(".backup-"));
}

async function findInstalledCourse(
  specsRoot: string,
  courseId: string,
): Promise<{ exists: boolean; packageDirectoryExists: boolean; legacyFiles: string[] }> {
  const installedRoot = resolve(specsRoot, courseId);
  const info = await lstat(installedRoot).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return undefined;
    throw error;
  });
  if (info && (info.isSymbolicLink() || !info.isDirectory())) {
    throw new Error(`Installation destination already exists and is not a course directory: ${installedRoot}`);
  }
  let hasMatchingPackage = false;
  for (const file of info ? await discoverCourseFiles(installedRoot) : []) {
    if (isTemporarySpecPath(specsRoot, file)) continue;
    try {
      if ((await loadSpec(file)).id === courseId) hasMatchingPackage = true;
    } catch {
      continue;
    }
  }
  if (info && !hasMatchingPackage) {
    throw new Error(
      `Installation destination already exists but does not contain a valid COURSE-SPEC with ID "${courseId}": ${installedRoot}`,
    );
  }
  const legacyFiles: string[] = [];
  for (const file of await discoverCourseFiles(specsRoot)) {
    if (isTemporarySpecPath(specsRoot, file)) continue;
    if (isWithin(installedRoot, file)) continue;
    try {
      if ((await loadSpec(file)).id === courseId) legacyFiles.push(file);
    } catch {
      continue;
    }
  }
  return {
    exists: Boolean(info || legacyFiles.length > 0),
    packageDirectoryExists: Boolean(info),
    legacyFiles,
  };
}

export async function addCourse(
  projectRoot: string,
  source: string,
  options: {
    force?: boolean;
    confirmReplacement?: (courseId: string) => Promise<boolean>;
    fetcher?: typeof fetch;
  } = {},
): Promise<{ course: CourseSpec; replaced: boolean; path: string }> {
  const specRoot = resolve(projectRoot, ".speclearn", "specs");
  const tempRoot = await mkdtemp(join(tmpdir(), "speclearn-add-"));
  const packageRoot = join(tempRoot, "package");
  const stagingRoot = join(specRoot, `.stage-${packageSlug(tempRoot)}`);
  let backupRoot: string | undefined;
  const backupMoves: Array<{ original: string; backup: string }> = [];
  try {
    const resolvedPackage = await resolveSource(projectRoot, source, tempRoot, options.fetcher ?? fetch);
    await mkdir(packageRoot, { recursive: true });
    const candidates = resolvedPackage.files.filter((file) => COURSE_FILE_PATTERN.test(file.path));
    const documents: Array<{ file: PackageFile; course: CourseSpec }> = [];
    const invalidDocuments: string[] = [];
    for (const candidate of candidates) {
      const path = resolve(packageRoot, candidate.path);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, candidate.contents, { flag: "wx" });
      try {
        documents.push({ file: candidate, course: await loadSpec(path) });
      } catch (error) {
        invalidDocuments.push(
          `${candidate.path}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    if (documents.length !== 1) {
      if (documents.length > 1) {
        throw new Error(
          `Course source contains multiple valid COURSE-SPEC documents: ${documents.map(({ file }) => file.path).join(", ")}.`,
        );
      }
      if (candidates.length === 1) {
        throw new Error(`Invalid COURSE-SPEC document:\n${invalidDocuments[0]}`);
      }
      throw new Error(
        candidates.length === 0
          ? "Course source does not contain a COURSE-SPEC document."
          : `Course source has no valid COURSE-SPEC document:\n${invalidDocuments.join("\n")}`,
      );
    }
    for (const file of resolvedPackage.files) {
      if (candidates.some((candidate) => candidate.path === file.path)) continue;
      const path = validatePackagePath(file.path);
      const target = resolve(packageRoot, path);
      if (!isWithin(packageRoot, target)) throw new Error(`Course package path escapes staging: ${file.path}`);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, file.contents, { flag: "wx" });
    }
    const { file: sourceSpec, course } = documents[0]!;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(course.id)) {
      throw new Error(`COURSE-SPEC ID is not safe for installation: ${course.id}`);
    }
    await ensureSpecRoot(projectRoot);
    const installedRoot = resolve(specRoot, course.id);
    const installedCourse = await findInstalledCourse(specRoot, course.id);
    const exists = installedCourse.exists;
    if (exists && !options.force) {
      if (!options.confirmReplacement || !(await options.confirmReplacement(course.id))) {
        throw new Error(
          `Course "${course.id}" is already installed. Confirm replacement or pass --force.`,
        );
      }
    }
    await mkdir(stagingRoot, { recursive: false });
    for (const file of resolvedPackage.files) {
      const stagedPath = resolve(stagingRoot, file.path);
      if (!isWithin(stagingRoot, stagedPath)) throw new Error(`Course path escapes staging: ${file.path}`);
      await mkdir(dirname(stagedPath), { recursive: true });
      await writeFile(stagedPath, file.contents, { flag: "wx" });
    }
    const stagedSpecPath = relative(projectRoot, join(stagingRoot, sourceSpec.path));
    const lint = await lintCourseFile(projectRoot, stagedSpecPath, stagingRoot);
    const lintErrors = lint.diagnostics.filter((entry) => entry.severity === "error");
    if (lintErrors.length > 0) {
      const details = lintErrors.map((entry) => `${entry.rule}: ${entry.message}`).join("\n");
      throw new Error(`Course lint failed; installation was not changed:\n${details}`);
    }
    if (exists) {
      backupRoot = join(
        specRoot,
        `.backup-${packageSlug(course.id)}-${createHash("sha256").update(tempRoot).digest("hex").slice(0, 8)}`,
      );
      await mkdir(backupRoot);
    }
    try {
      if (backupRoot) {
        if (installedCourse.packageDirectoryExists) {
          const packageBackup = join(backupRoot, "package");
          await rename(installedRoot, packageBackup);
          backupMoves.push({ original: installedRoot, backup: packageBackup });
        }
        for (const legacyFile of installedCourse.legacyFiles) {
          const legacyBackup = resolve(backupRoot, "legacy", relative(specRoot, legacyFile));
          if (!isWithin(backupRoot, legacyBackup)) {
            throw new Error(`Existing course path escapes the backup directory: ${legacyFile}`);
          }
          await mkdir(dirname(legacyBackup), { recursive: true });
          await rename(legacyFile, legacyBackup);
          backupMoves.push({ original: legacyFile, backup: legacyBackup });
        }
      }
      await rename(stagingRoot, installedRoot);
    } catch (error) {
      for (const move of [...backupMoves].reverse()) {
        await mkdir(dirname(move.original), { recursive: true });
        await rename(move.backup, move.original);
      }
      backupMoves.length = 0;
      if (backupRoot) {
        await rm(backupRoot, { recursive: true, force: true });
        backupRoot = undefined;
      }
      throw error;
    }
    if (backupRoot) {
      await rm(backupRoot, { recursive: true, force: false });
      backupRoot = undefined;
      backupMoves.length = 0;
    }
    return {
      course,
      replaced: exists,
      path: join(".speclearn", "specs", course.id, sourceSpec.path).replace(/\\/g, "/"),
    };
  } finally {
    await rm(stagingRoot, { recursive: true, force: true });
    await rm(tempRoot, { recursive: true, force: true });
  }
}

function progressSummary(modules: ProgressModule[], total: number): Pick<CourseListEntry, "status" | "completed" | "skipped" | "total"> {
  const completed = modules.filter((module) => module.status === "completed").length;
  const skipped = modules.filter((module) => module.status === "skipped" || module.status === "skipped_mastered").length;
  const resolved = completed + skipped;
  return {
    status: resolved === total ? "completed" : "in_progress",
    completed,
    skipped,
    total,
  };
}

export async function listCourses(projectRoot: string): Promise<CourseListEntry[]> {
  const specsRoot = resolve(projectRoot, ".speclearn", "specs");
  const progress = await readAllProgress(projectRoot);
  const courses: CourseListEntry[] = [];
  for (const courseFile of (await discoverCourseFiles(specsRoot)).filter(
    (file) => !isTemporarySpecPath(specsRoot, file),
  )) {
    try {
      const course = await loadSpec(courseFile);
      const state = progress?.courses[course.id];
      courses.push({
        id: course.id,
        title: course.title,
        ...(state
          ? progressSummary(state.modules, course.modules.length)
          : { status: "not_started" as const, completed: 0, skipped: 0, total: course.modules.length }),
      });
    } catch (error) {
      courses.push({
        id: courseFile.slice(courseFile.lastIndexOf(sep) + 1),
        status: "not_started",
        completed: 0,
        skipped: 0,
        total: 0,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return courses.sort((left, right) => left.id.localeCompare(right.id));
}
