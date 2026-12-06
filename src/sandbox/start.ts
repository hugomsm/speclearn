import { loadSpec } from "../parser/load-spec.js";
import { readProjectConfig, type CourseIntroMode } from "../config.js";
import {
  readProgress,
  reconcilePrerequisiteAvailability,
  writeProgress,
  type ProgressState,
} from "../state/progress.js";
import { createLearningBranch, createSandboxDirectory, inspectGitStatus } from "./sandbox.js";

export interface StartOptions {
  /** Override the delivery mode for this session without mutating the course file. */
  mode?: "sandbox" | "workspace" | undefined;
  /** Override the saved course-introduction preference for this start only. */
  intro?: boolean | undefined;
}

export interface StartResult {
  courseId: string;
  courseStart: { isNewCourse: boolean; isFirstCourse: boolean };
  showCourseIntro: boolean;
  mode: "sandbox" | "workspace";
  sandbox: { branch?: string; path?: string };
  progress: ProgressState;
}

export async function startCourse(
  projectRoot: string,
  coursePath: string,
  options: StartOptions = {},
): Promise<StartResult> {
  const course = await loadSpec(coursePath);
  // Effective mode: CLI flag > course declaration > default sandbox
  const effectiveMode: "sandbox" | "workspace" = options.mode ?? course.mode ?? "sandbox";
  const config = await readProjectConfig(projectRoot);

  let sandbox: { branch?: string; path?: string };

  if (effectiveMode === "workspace") {
    // Workspace mode: operate directly in existing files, no branch or directory isolation.
    sandbox = { path: "." };
  } else {
    const gitStatus = await inspectGitStatus(projectRoot);

    if (gitStatus.isGitRepository && !gitStatus.isClean) {
      throw new Error(
        "The Git working tree has uncommitted changes. Commit or stash unrelated work before starting a course, or use a separate .speclearn/sandbox/ directory.",
      );
    }

    if (gitStatus.isGitRepository) {
      const branch = await createLearningBranch(projectRoot, course.id);
      sandbox = { branch };
    } else {
      const path = await createSandboxDirectory(projectRoot, course.id);
      sandbox = { path };
    }
  }

  const existing = await readProgress(projectRoot);
  const resumingCourse = existing?.active_course_id === course.id;
  const startedCourseIds =
    existing?.course_start_history?.started_course_ids ??
    (existing?.active_course_id ? [existing.active_course_id] : []);
  const isNewCourse = !startedCourseIds.includes(course.id);
  const previousFirstCourseId =
    existing?.course_start_history?.first_course_id ?? existing?.active_course_id ?? null;
  const isFirstCourse = previousFirstCourseId === null && isNewCourse;
  const introMode: CourseIntroMode = config.course_intro ?? "new-course";
  const configuredIntro =
    introMode === "new-course"
      ? isNewCourse
      : introMode === "first-time"
        ? isFirstCourse
        : false;
  const showCourseIntro = options.intro ?? configuredIntro;
  const courseStartHistory = {
    first_course_id: previousFirstCourseId ?? course.id,
    started_course_ids: [...new Set([...startedCourseIds, course.id])],
  };
  const modules = course.modules.map((module) => {
    const previous = resumingCourse
      ? existing.modules.find((item) => item.id === module.id)
      : undefined;
    return previous ?? {
      id: module.id,
      status: module.prerequisites.length === 0 ? "available" as const : "locked" as const,
      initial_failure_verified: false,
    };
  });

  const progress: ProgressState = {
    active_course_id: course.id,
    active_course_path: coursePath,
    course_intro_due: showCourseIntro,
    course_start_history: courseStartHistory,
    // Persist session mode override only if it differs from the course default
    ...(options.mode !== undefined ? { mode: effectiveMode } : {}),
    sandbox,
    modules: reconcilePrerequisiteAvailability(course.modules, modules),
  };
  await writeProgress(projectRoot, progress);

  return {
    courseId: course.id,
    courseStart: { isNewCourse, isFirstCourse },
    showCourseIntro,
    mode: effectiveMode,
    sandbox,
    progress,
  };
}
