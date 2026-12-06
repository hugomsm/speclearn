import { execFile } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface GitStatus {
  isGitRepository: boolean;
  isClean: boolean;
  output: string;
}

export async function inspectGitStatus(projectRoot: string): Promise<GitStatus> {
  try {
    await execFileAsync("git", ["rev-parse", "--is-inside-work-tree"], { cwd: projectRoot });
  } catch {
    return { isGitRepository: false, isClean: true, output: "" };
  }

  try {
    const { stdout } = await execFileAsync("git", ["status", "--porcelain"], { cwd: projectRoot });
    return { isGitRepository: true, isClean: stdout.trim().length === 0, output: stdout };
  } catch (error) {
    throw new Error(`Unable to inspect Git status: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export function courseSlug(courseId: string): string {
  const slug = courseId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return slug || "course";
}

export async function createSandboxDirectory(projectRoot: string, courseId: string): Promise<string> {
  const path = join(projectRoot, ".speclearn", "sandbox", courseSlug(courseId));
  await mkdir(path, { recursive: true });
  return path;
}

export async function createLearningBranch(projectRoot: string, courseId: string): Promise<string> {
  const branch = `speclearn/${courseSlug(courseId)}`;
  try {
    await execFileAsync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`], { cwd: projectRoot });
    await execFileAsync("git", ["switch", branch], { cwd: projectRoot });
  } catch {
    await execFileAsync("git", ["switch", "-c", branch], { cwd: projectRoot });
  }
  return branch;
}

export async function createLearningWorktree(projectRoot: string, courseId: string): Promise<{
  branch: string;
  path: string;
}> {
  const gitStatus = await inspectGitStatus(projectRoot);
  if (!gitStatus.isGitRepository) {
    throw new Error("Cannot create an isolated worktree because this project is not inside a Git repository.");
  }
  if (!gitStatus.isClean) {
    throw new Error(
      "Cannot create an isolated worktree while the Git working tree has uncommitted changes. Commit or stash them first.",
    );
  }
  const branch = `speclearn/${courseSlug(courseId)}`;
  const worktreePath = resolve(
    projectRoot,
    "..",
    `${basename(projectRoot)}-${courseSlug(courseId)}-worktree`,
  );
  await mkdir(dirname(worktreePath), { recursive: true });
  try {
    await execFileAsync("git", ["worktree", "add", "-b", branch, worktreePath, "HEAD"], {
      cwd: projectRoot,
    });
  } catch (error) {
    throw new Error(
      `Unable to create isolated worktree for ${courseId}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return { branch, path: worktreePath };
}

export async function currentGitBranch(projectRoot: string): Promise<string | undefined> {
  try {
    const { stdout } = await execFileAsync("git", ["branch", "--show-current"], { cwd: projectRoot });
    return stdout.trim() || undefined;
  } catch {
    return undefined;
  }
}
