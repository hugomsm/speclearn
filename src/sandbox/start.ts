import { loadSpec } from "../parser/load-spec.js";
import { readProjectConfig, type CourseIntroMode } from "../config.js";
import {
  readAllProgress,
  reconcilePrerequisiteAvailability,
  writeProgress,
  type ProgressState,
} from "../state/progress.js";
import { createLearningWorktree, createSandboxDirectory } from "./sandbox.js";
import { CourseCollisionError, findCourseCollisions } from "./collisions.js";

export interface StartOptions {
  /** Override the delivery mode for this session without mutating the course file. */
  mode?: "sandbox" | "workspace" | "chaos" | undefined;
  /** Override the saved course-introduction preference for this start only. */
  intro?: boolean | undefined;
  collisionResolution?: "continue-on-branch" | "worktree" | undefined;
}

export interface StartResult {
  courseId: string;
  courseStart: { isNewCourse: boolean; isFirstCourse: boolean };
  showCourseIntro: boolean;
  mode: "sandbox" | "workspace" | "chaos";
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
  const effectiveMode: "sandbox" | "workspace" | "chaos" =
    options.mode ?? course.mode ?? "sandbox";
  const config = await readProjectConfig(projectRoot);
  let sandbox: { branch?: string; path?: string };
  const collisions = await findCourseCollisions(projectRoot, course, effectiveMode);
  if (collisions.length > 0) {
    if (!options.collisionResolution) {
      throw new CourseCollisionError(collisions);
    }
    if (
      options.collisionResolution === "continue-on-branch" &&
      collisions.some((collision) => collision.requiresIsolation)
    ) {
      throw new CourseCollisionError(collisions);
    }
    if (options.collisionResolution === "worktree") {
      sandbox = await createLearningWorktree(projectRoot, course.id);
    } else {
      sandbox = effectiveMode === "sandbox"
        ? { path: await createSandboxDirectory(projectRoot, course.id) }
        : { path: "." };
    }
  } else if (effectiveMode === "sandbox") {
    sandbox = { path: await createSandboxDirectory(projectRoot, course.id) };
  } else {
    sandbox = { path: "." };
  }
  const existing = await readAllProgress(projectRoot);
  const existingCourse = existing?.courses[course.id];
  const resumingCourse = existingCourse !== undefined;
  const startedCourseIds =
    existing?.course_start_history?.started_course_ids ?? Object.keys(existing?.courses ?? {});
  const isNewCourse = !startedCourseIds.includes(course.id);
  const previousFirstCourseId =
    existing?.course_start_history?.first_course_id ?? startedCourseIds[0] ?? null;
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
      ? existingCourse?.modules.find((item) => item.id === module.id)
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
    mode: effectiveMode,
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
