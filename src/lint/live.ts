import { exec } from "node:child_process";
import { chmod, copyFile, lstat, mkdir, mkdtemp, readdir, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import type { CourseModule } from "../schema/course-spec.js";
import { loadSpec } from "../parser/load-spec.js";
import { commandPathArguments } from "./static.js";
import type { LintDiagnostic } from "./types.js";

export type InitialCheckStatus =
  | "confirmed"
  | "already_passing"
  | "launch_error"
  | "isolation_error"
  | "cleanup_error";

export interface InitialCheck {
  module: string;
  status: InitialCheckStatus;
  command: string;
  message: string;
  exitCode?: number;
}

export interface InitialChecksResult {
  checks: InitialCheck[];
  diagnostics: LintDiagnostic[];
}

export interface LiveCheckDependencies {
  makeTemporaryDirectory?: (prefix: string) => Promise<string>;
  removeTemporaryDirectory?: (path: string) => Promise<void>;
}

function isWithinRoot(root: string, target: string): boolean {
  const path = relative(root, target);
  return path !== "" && path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}

function pathsOverlap(left: string, right: string): boolean {
  return left === right || left.startsWith(`${right}${sep}`) || right.startsWith(`${left}${sep}`);
}

function checkDiagnostic(
  courseId: string,
  courseFile: string,
  check: InitialCheck,
): LintDiagnostic | undefined {
  if (check.status === "confirmed") return undefined;
  return {
    severity: "error",
    rule: `lint.baseline.${check.status}`,
    message: check.message,
    suggestion:
      check.status === "already_passing"
        ? "Strengthen the module's feature-test assertions so they fail before implementation."
        : "Resolve the isolation or command issue; lint never falls back to running tests in the original workspace.",
    course: courseId,
    module: check.module,
    file: courseFile,
  };
}

async function copyProjectTree(
  sourceRoot: string,
  destinationRoot: string,
  sourcePath = sourceRoot,
  destinationPath = destinationRoot,
  activePaths = new Set<string>(),
): Promise<void> {
  const relativeSource = relative(sourceRoot, sourcePath).replace(/\\/g, "/");
  if (
    relativeSource.split("/").some((part) => part === ".git") ||
    relativeSource === ".speclearn/state" ||
    relativeSource.startsWith(".speclearn/state/")
  ) {
    return;
  }

  const sourceRealPath = await realpath(sourcePath);
  if (
    (sourceRealPath !== sourceRoot && !isWithinRoot(sourceRoot, sourceRealPath)) ||
    activePaths.has(sourceRealPath)
  ) {
    return;
  }
  const info = await lstat(sourcePath);
  if (info.isSymbolicLink()) {
    const linkedPath = await realpath(sourcePath);
    if (linkedPath !== sourceRoot && !isWithinRoot(sourceRoot, linkedPath)) return;
    await copyProjectTree(sourceRoot, destinationRoot, linkedPath, destinationPath, activePaths);
    return;
  }

  if (info.isDirectory()) {
    await mkdir(destinationPath, { recursive: true });
    activePaths.add(sourceRealPath);
    const entries = await readdir(sourcePath, { withFileTypes: true });
    for (const entry of entries) {
      await copyProjectTree(
        sourceRoot,
        destinationRoot,
        join(sourcePath, entry.name),
        join(destinationPath, entry.name),
        activePaths,
      );
    }
    activePaths.delete(sourceRealPath);
    return;
  }

  if (info.isFile()) {
    await mkdir(dirname(destinationPath), { recursive: true });
    await copyFile(sourcePath, destinationPath);
    await chmod(destinationPath, info.mode);
  }
}

function runCommand(
  command: string,
  workingDirectory: string,
): Promise<{ exitCode: number; launchError?: string; commandError?: string }> {
  return new Promise((resolveResult) => {
    exec(
      command,
      { cwd: workingDirectory, windowsHide: true, timeout: 120_000, maxBuffer: 10 * 1024 * 1024 },
      (error, _stdout, stderr) => {
        const detail = error instanceof Error ? error.message : String(error ?? "");
        const normalizedStderr = String(stderr).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        const launchError =
          error && typeof error.code === "string"
            ? detail
            : /is not recognized as an internal or external command|reconhecido como um comando interno|command not found|:\s.+ not found$/im.test(
                  normalizedStderr,
                )
              ? String(stderr).trim()
              : undefined;
        const commandError =
          error && (error.killed || error.signal)
            ? `The test command did not finish normally (${error.signal ?? "timeout"}).`
            : undefined;
        resolveResult({
          exitCode: typeof error?.code === "number" ? error.code : error ? 1 : 0,
          ...(launchError ? { launchError } : {}),
          ...(commandError ? { commandError } : {}),
        });
      },
    ).on("error", (error) => {
      resolveResult({ exitCode: 1, launchError: error.message });
    });
  });
}

async function checkModule(
  projectRoot: string,
  courseId: string,
  courseFile: string,
  module: CourseModule,
  dependencies: LiveCheckDependencies,
): Promise<InitialCheck> {
  const command = module.verification.test_command;
  const targetPaths: string[] = [];
  for (const target of module.target_files ?? []) {
    const resolved = resolve(projectRoot, target);
    if (!isWithinRoot(projectRoot, resolved)) {
      return {
        module: module.id,
        status: "isolation_error",
        command,
        message: `Target "${target}" is outside the project root and cannot be isolated safely.`,
      };
    }
    targetPaths.push(resolved);
  }
  if (targetPaths.length === 0) {
    return {
      module: module.id,
      status: "isolation_error",
      command,
      message: `Module "${module.id}" has no target_files to remove for an initial test check.`,
    };
  }

  const testReferences = [
    ...(module.verification.test_files ?? []),
    ...commandPathArguments(command),
  ];
  for (const target of targetPaths) {
    for (const reference of testReferences) {
      const testPath = resolve(projectRoot, reference);
      if (!isWithinRoot(projectRoot, testPath)) {
        return {
          module: module.id,
          status: "isolation_error",
          command,
          message: `Test path "${reference}" is outside the project root and cannot be isolated safely.`,
        };
      }
      if (pathsOverlap(target, testPath)) {
        return {
          module: module.id,
          status: "isolation_error",
          command,
          message: `Target "${relative(projectRoot, target)}" overlaps a declared test path and cannot be removed safely.`,
        };
      }
    }
  }

  const coursePath = resolve(projectRoot, courseFile);
  if (!isWithinRoot(projectRoot, coursePath)) {
    return {
      module: module.id,
      status: "isolation_error",
      command,
      message: "The course file is outside the project root and cannot be copied into an isolated workspace.",
    };
  }

  let temporaryDirectory: string | undefined;
  let check: InitialCheck | undefined;
  try {
    const makeTemporaryDirectory = dependencies.makeTemporaryDirectory ?? mkdtemp;
    temporaryDirectory = await makeTemporaryDirectory(join(tmpdir(), "speclearn-lint-check-"));
    const isolatedRoot = join(temporaryDirectory, "workspace");
    await mkdir(isolatedRoot, { recursive: true });
    await copyProjectTree(projectRoot, isolatedRoot);

    for (const target of targetPaths) {
      const copiedTarget = join(isolatedRoot, relative(projectRoot, target));
      try {
        const info = await lstat(copiedTarget);
        if (info.isDirectory()) {
          throw new Error(`Target "${relative(projectRoot, target)}" is a directory, not a file.`);
        }
        await rm(copiedTarget);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }

    const result = await runCommand(command, isolatedRoot);
    if (result.launchError || result.commandError) {
      check = {
        module: module.id,
        status: "launch_error",
        command,
        message: result.launchError
          ? `Could not launch test command for "${module.id}": ${result.launchError}`
          : result.commandError ?? "The test command did not finish normally.",
        exitCode: result.exitCode,
      };
    } else if (result.exitCode === 0) {
      check = {
        module: module.id,
        status: "already_passing",
        command,
        message: `Test command for "${module.id}" passes before its target files are present.`,
        exitCode: result.exitCode,
      };
    } else {
      check = {
        module: module.id,
        status: "confirmed",
        command,
        message: `Initial failing test check confirmed for "${module.id}".`,
        exitCode: result.exitCode,
      };
    }
  } catch (error) {
    check = {
      module: module.id,
      status: "isolation_error",
      command,
      message: `Could not prepare an isolated workspace for "${module.id}": ${error instanceof Error ? error.message : String(error)}`,
    };
  } finally {
    if (temporaryDirectory) {
      try {
        const removeTemporaryDirectory =
          dependencies.removeTemporaryDirectory ??
          (async (path: string) => rm(path, { recursive: true, force: true }));
        await removeTemporaryDirectory(temporaryDirectory);
      } catch (error) {
        const earlierProblem = check?.message;
        check = {
          module: module.id,
          status: "cleanup_error",
          command,
          message: `${earlierProblem ? `${earlierProblem} ` : ""}Could not clean up the temporary lint workspace: ${error instanceof Error ? error.message : String(error)}`,
        };
      }
    }
  }

  if (!check) {
    throw new Error(`No initial test check outcome was produced for module "${module.id}".`);
  }
  return check;
}

export async function checkInitialFailures(
  projectRoot: string,
  courseFilePath: string,
  dependencies: LiveCheckDependencies = {},
): Promise<InitialChecksResult> {
  const courseFile = resolve(projectRoot, courseFilePath);
  const course = await loadSpec(courseFile);
  const checks: InitialCheck[] = [];
  const diagnostics: LintDiagnostic[] = [];
  for (const module of course.modules) {
    const check = await checkModule(
      projectRoot,
      course.id,
      courseFilePath,
      module,
      dependencies,
    );
    checks.push(check);
    const issue = checkDiagnostic(course.id, relative(projectRoot, courseFile), check);
    if (issue) diagnostics.push(issue);
  }
  return { checks, diagnostics };
}
