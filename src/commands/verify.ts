import { exec } from "node:child_process";
import { join, resolve } from "node:path";
import { loadSpec, type LoadedCourseSpec } from "../parser/load-spec.js";
import { discoverCourseFiles } from "../lint/static.js";
import {
  readProgress,
  reconcilePrerequisiteAvailability,
  writeProgress,
  type ProgressState,
} from "../state/progress.js";
import {
  createVerificationSignature,
  lockTestFiles,
  verifyTestFiles,
} from "../security/integrity.js";

export interface VerificationResult {
  courseId: string;
  moduleId: string;
  testCommand: string;
  exitCode: number;
  stdout: string;
  stderr: string;
  integrityErrors: string[];
  verificationSignature?: string;
  rubricChecks: string[];
  gitDiff: string;
  completed: boolean;
  regressionCommand?: string;
  regressionExitCode?: number;
  regressionStdout?: string;
  regressionStderr?: string;
  preconditionError?: string;
  launchError?: string;
}

export interface InitialFailureCheckResult {
  courseId: string;
  moduleId: string;
  testCommand: string;
  outcome: "confirmed" | "already_passing" | "launch_error" | "integrity_error";
  message: string;
  exitCode: number;
  stdout: string;
  stderr: string;
  integrityErrors: string[];
  launchError?: string;
}

export interface CourseAuditResult {
  courseId: string;
  modules: Array<{
    moduleId: string;
    status: "completed" | "skipped" | "invalidated";
    reason?: string;
  }>;
  exitCode: number;
}

interface CommandResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  launchError?: string;
}

async function findCoursePath(projectRoot: string, state: ProgressState): Promise<string> {
  if (state.active_course_path) {
    return state.active_course_path;
  }

  const specsRoot = join(projectRoot, ".speclearn", "specs");
  for (const courseFile of await discoverCourseFiles(specsRoot)) {
    try {
      if ((await loadSpec(courseFile)).id === state.active_course_id) {
        return courseFile;
      }
    } catch {
      continue;
    }
  }

  throw new Error(`No COURSE-SPEC path is available for ${state.active_course_id ?? "the selected course"}. Run speclearn start <course> first.`);
}

function executionRoot(projectRoot: string, state: ProgressState): string {
  if (state.sandbox.path && state.sandbox.path !== ".") {
    return resolve(projectRoot, state.sandbox.path);
  }
  return projectRoot;
}

function resolveModule(course: LoadedCourseSpec, state: ProgressState, requestedModuleId?: string) {
  const moduleId = requestedModuleId ??
    state.modules.find((item) => item.status === "in_progress")?.id ??
    state.modules.find((item) => item.status === "available")?.id;

  if (!moduleId) {
    throw new Error("No active module is available. Run speclearn start <course> first.");
  }

  const module = course.modules.find((item) => item.id === moduleId);
  if (!module) {
    throw new Error(`Module not found in the active course: ${moduleId}`);
  }

  return module;
}

function runCommand(command: string, cwd: string): Promise<CommandResult> {
  return new Promise((resolve) => {
    const child = exec(command, { cwd, windowsHide: true }, (error, stdout, stderr) => {
      const normalizedStderr = stderr.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const launchError =
        error && typeof error.code === "string"
          ? error.message
          : /is not recognized as an internal or external command|reconhecido como um comando interno|command not found|:\s.+ not found$/im.test(
                normalizedStderr,
              )
            ? stderr.trim()
            : undefined;
      resolve({
        exitCode: typeof error?.code === "number" ? error.code : error ? 1 : 0,
        stdout,
        stderr,
        ...(launchError ? { launchError } : {}),
      });
    });
    child.on("error", (error) => {
      resolve({ exitCode: 1, stdout: "", stderr: error.message, launchError: error.message });
    });
  });
}

export async function verifyInitialFailure(
  projectRoot: string,
  requestedModuleId: string,
  courseId?: string,
): Promise<InitialFailureCheckResult> {
  const state = await readProgress(projectRoot, courseId);
  if (!state) {
    throw new Error("No active progress state. Run speclearn start <course> first.");
  }

  const coursePath = await findCoursePath(projectRoot, state);
  const course = await loadSpec(coursePath);
  const module = resolveModule(course, state, requestedModuleId);
  const runRoot = executionRoot(projectRoot, state);
  const progressModule = state.modules.find((item) => item.id === module.id);
  if (!progressModule) {
    throw new Error(`Module progress is not initialized: ${module.id}. Run speclearn start first.`);
  }
  if (progressModule.status === "completed") {
    throw new Error("The Initial Failing Test Check must run before module implementation.");
  }
  if (progressModule.initial_failure_verified === true && progressModule.status !== "invalidated") {
    return {
      courseId: course.id,
      moduleId: module.id,
      testCommand: module.verification.test_command,
      outcome: "confirmed",
      message: "Confirmed module tests fail before implementation begins.",
      exitCode: 0,
      stdout: "",
      stderr: "",
      integrityErrors: [],
    };
  }
  if (
    progressModule.status === "invalidated" &&
    (progressModule.verification_signature || progressModule.completed_at)
  ) {
    throw new Error(
      `Module ${module.id} has invalidated completion evidence. Run speclearn verify ${module.id} or speclearn skip ${module.id} to recover it.`,
    );
  }

  const testFiles = module.verification.test_files ?? [];
  const integrity =
    testFiles.length === 0
      ? { valid: true, hashes: {}, errors: [] }
      : await lockTestFiles(runRoot, testFiles);
  if (!integrity.valid) {
    return {
      courseId: course.id,
      moduleId: module.id,
      testCommand: module.verification.test_command,
      outcome: "integrity_error",
      message: "Initial Failing Test Check could not verify the declared test files.",
      exitCode: -1,
      stdout: "",
      stderr: "",
      integrityErrors: integrity.errors,
    };
  }

  const result = await runCommand(module.verification.test_command, runRoot);
  if (result.launchError) {
    return {
      courseId: course.id,
      moduleId: module.id,
      testCommand: module.verification.test_command,
      outcome: "launch_error",
      message: `Could not launch module test command: ${result.launchError}`,
      exitCode: 1,
      stdout: result.stdout,
      stderr: result.stderr,
      integrityErrors: [],
      launchError: result.launchError,
    };
  }
  if (result.exitCode === 0) {
    return {
      courseId: course.id,
      moduleId: module.id,
      testCommand: module.verification.test_command,
      outcome: "already_passing",
      message:
        "Test suite already passes with no code written—strengthen test assertions before starting.",
      exitCode: 1,
      stdout: result.stdout,
      stderr: result.stderr,
      integrityErrors: [],
    };
  }

  const modules = state.modules.map((item) =>
    item.id === module.id
      ? {
          ...item,
          ...(progressModule.status === "invalidated"
            ? {
                status: "available" as const,
                verification_signature: undefined,
                completed_at: undefined,
              }
            : {}),
          ...(testFiles.length > 0 ? { test_file_sha256: integrity.hashes } : {}),
          initial_failure_verified: true,
        }
      : item,
  );
  await writeProgress(projectRoot, {
    ...state,
    modules: reconcilePrerequisiteAvailability(course.modules, modules),
  });

  return {
    courseId: course.id,
    moduleId: module.id,
    testCommand: module.verification.test_command,
    outcome: "confirmed",
    message: "Confirmed module tests fail before implementation begins.",
    exitCode: 0,
    stdout: result.stdout,
    stderr: result.stderr,
    integrityErrors: [],
  };
}

async function gitDiff(projectRoot: string): Promise<string> {
  return new Promise((resolve) => {
    exec("git diff --stat; git diff", { cwd: projectRoot, windowsHide: true }, (error, stdout) => {
      resolve(error ? "" : stdout);
    });
  });
}

export async function verifyModule(
  projectRoot: string,
  requestedModuleId?: string,
  courseId?: string,
): Promise<VerificationResult> {
  const state = await readProgress(projectRoot, courseId);
  if (!state) {
    throw new Error("No active progress state. Run speclearn start <course> first.");
  }

  const coursePath = await findCoursePath(projectRoot, state);
  const course = await loadSpec(coursePath);
  const module = resolveModule(course, state, requestedModuleId);
  const runRoot = executionRoot(projectRoot, state);
  const progressModule = state.modules.find((item) => item.id === module.id);
  const grandfatheredCompletion =
    progressModule?.status === "completed" &&
    progressModule.initial_failure_verified === undefined;

  if (
    !progressModule ||
    (progressModule.status === "invalidated" ||
      (!grandfatheredCompletion && progressModule.initial_failure_verified !== true))
  ) {
    return {
      courseId: course.id,
      moduleId: module.id,
      testCommand: module.verification.test_command,
      exitCode: -1,
      stdout: "",
      stderr: "",
      integrityErrors: [],
      rubricChecks: module.verification.rubric_checks,
      gitDiff: await gitDiff(projectRoot),
      completed: false,
      preconditionError: `Initial Failing Test Check has not been confirmed. Run speclearn verify ${module.id} --baseline before implementation or completion.`,
    };
  }

  const testFiles = module.verification.test_files ?? [];
  let integrity: Awaited<ReturnType<typeof verifyTestFiles>>;

  if (testFiles.length === 0) {
    // No test files declared — integrity check is not applicable; treat as valid.
    integrity = { valid: true, hashes: {}, errors: [] };
  } else if (
    !progressModule?.test_file_sha256 ||
    Object.keys(progressModule.test_file_sha256).length === 0
  ) {
    integrity = await lockTestFiles(runRoot, testFiles);
    if (integrity.valid) {
      const modules = state.modules.map((item) =>
        item.id === module.id ? { ...item, test_file_sha256: integrity.hashes } : item,
      );
      await writeProgress(projectRoot, { ...state, modules });
    }
  } else {
    integrity = await verifyTestFiles(
      runRoot,
      progressModule?.test_file_sha256,
      testFiles,
    );
  }

  if (!integrity.valid) {
    return {
      courseId: course.id,
      moduleId: module.id,
      testCommand: module.verification.test_command,
      exitCode: -1,
      stdout: "",
      stderr: "",
      integrityErrors: integrity.errors,
      rubricChecks: module.verification.rubric_checks,
      gitDiff: await gitDiff(projectRoot),
      completed: false,
    };
  }

  const result = await runCommand(module.verification.test_command, runRoot);
  const integrityErrors: string[] = [];

  if (result.exitCode !== 0) {
    return {
      courseId: course.id,
      moduleId: module.id,
      testCommand: module.verification.test_command,
      ...result,
      integrityErrors,
      rubricChecks: module.verification.rubric_checks,
      gitDiff: await gitDiff(projectRoot),
      completed: false,
    };
  }

  // Run optional regression command before marking complete
  if (module.verification.regression_command) {
    const regressionResult = await runCommand(module.verification.regression_command, runRoot);
    if (regressionResult.exitCode !== 0) {
      return {
        courseId: course.id,
        moduleId: module.id,
        testCommand: module.verification.test_command,
        exitCode: 0,
        stdout: result.stdout,
        stderr: result.stderr,
        integrityErrors,
        rubricChecks: module.verification.rubric_checks,
        gitDiff: await gitDiff(projectRoot),
        completed: false,
        regressionCommand: module.verification.regression_command,
        regressionExitCode: regressionResult.exitCode,
        regressionStdout: regressionResult.stdout,
        regressionStderr: regressionResult.stderr,
      };
    }
  }

  const verificationSignature = createVerificationSignature(
    course.id,
    module.id,
    module.verification.test_command,
    0,
  );

  const completedModules = state.modules.map((item) => {
    if (item.id === module.id) {
      return {
        ...item,
        status: "completed" as const,
        test_file_sha256: integrity.hashes,
        verification_signature: verificationSignature,
        completed_at: new Date().toISOString(),
      };
    }
    return item;
  });

  const modules = reconcilePrerequisiteAvailability(course.modules, completedModules);

  await writeProgress(projectRoot, { ...state, modules });

  return {
    courseId: course.id,
    moduleId: module.id,
    testCommand: module.verification.test_command,
    ...result,
    integrityErrors,
    verificationSignature,
    rubricChecks: module.verification.rubric_checks,
    gitDiff: await gitDiff(projectRoot),
    completed: true,
  };
}

export async function verifyAllModules(
  projectRoot: string,
  courseId?: string,
): Promise<CourseAuditResult> {
  const state = await readProgress(projectRoot, courseId);
  if (!state) {
    throw new Error("No active progress state. Run speclearn start <course> first.");
  }

  const coursePath = await findCoursePath(projectRoot, state);
  const course = await loadSpec(coursePath);
  const runRoot = executionRoot(projectRoot, state);
  const modules = [...state.modules];
  const outcomes: CourseAuditResult["modules"] = [];
  let exitCode = 0;

  for (const courseModule of course.modules) {
    const progressIndex = modules.findIndex((item) => item.id === courseModule.id);
    const progressModule = modules[progressIndex];
    if (!progressModule) {
      continue;
    }

    if (progressModule.status === "skipped") {
      outcomes.push({ moduleId: courseModule.id, status: "skipped" });
      continue;
    }
    if (progressModule.status === "invalidated") {
      outcomes.push({
        moduleId: courseModule.id,
        status: "invalidated",
        reason: "Progress state is invalid and requires verify or skip.",
      });
      continue;
    }
    if (progressModule.status !== "completed") {
      continue;
    }

    const testFiles = courseModule.verification.test_files ?? [];
    const integrity =
      testFiles.length === 0
        ? { valid: true, hashes: {}, errors: [] }
        : await verifyTestFiles(runRoot, progressModule.test_file_sha256, testFiles);

    let failureReason: string | undefined;
    if (!integrity.valid) {
      failureReason = integrity.errors.join("; ");
    } else {
      const testResult = await runCommand(courseModule.verification.test_command, runRoot);
      if (testResult.exitCode !== 0) {
        failureReason = `Test command exited with code ${testResult.exitCode}.`;
      } else if (courseModule.verification.regression_command) {
        const regressionResult = await runCommand(
          courseModule.verification.regression_command,
          runRoot,
        );
        if (regressionResult.exitCode !== 0) {
          failureReason = `Regression command exited with code ${regressionResult.exitCode}.`;
        }
      }
    }

    if (failureReason) {
      modules[progressIndex] = {
        ...progressModule,
        status: "invalidated",
        verification_signature: undefined,
        completed_at: undefined,
      };
      outcomes.push({
        moduleId: courseModule.id,
        status: "invalidated",
        reason: failureReason,
      });
      exitCode = 1;
    } else {
      modules[progressIndex] = {
        ...progressModule,
        completed_at: new Date().toISOString(),
      };
      outcomes.push({ moduleId: courseModule.id, status: "completed" });
    }
  }

  const reconciledModules = reconcilePrerequisiteAvailability(course.modules, modules);
  const outcomeById = new Map(outcomes.map((outcome) => [outcome.moduleId, outcome]));
  const reportedModules: CourseAuditResult["modules"] = [];

  for (const courseModule of course.modules) {
    const progressModule = reconciledModules.find((item) => item.id === courseModule.id);
    if (!progressModule) {
      continue;
    }

    const outcome = outcomeById.get(courseModule.id);
    if (progressModule.status === "invalidated") {
      reportedModules.push(
        outcome?.status === "invalidated"
          ? outcome
          : {
              moduleId: courseModule.id,
              status: "invalidated",
              reason:
                outcome
                  ? "A prerequisite was invalidated during the audit."
                  : "Progress state is invalid or a prerequisite was invalidated.",
            },
      );
    } else if (
      progressModule.status === "completed" ||
      progressModule.status === "skipped"
    ) {
      reportedModules.push(
        outcome ?? { moduleId: courseModule.id, status: progressModule.status },
      );
    }
  }

  await writeProgress(projectRoot, { ...state, modules: reconciledModules });
  return { courseId: course.id, modules: reportedModules, exitCode };
}
