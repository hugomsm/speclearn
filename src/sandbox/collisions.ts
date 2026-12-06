import { resolve, sep } from "node:path";
import { loadSpec } from "../parser/load-spec.js";
import type { CourseSpec } from "../schema/course-spec.js";
import { readAllProgress, type ProgressState } from "../state/progress.js";
import { discoverCourseFiles } from "../lint/static.js";
import { currentGitBranch } from "./sandbox.js";

export interface CourseCollision {
  courseId: string;
  mode: "sandbox" | "workspace" | "chaos";
  overlapPaths: string[];
  requiresIsolation: boolean;
}
export class CourseCollisionError extends Error {
  constructor(readonly collisions: CourseCollision[]) {
    const details = collisions.map((collision) => {
      const overlap = collision.overlapPaths.length > 0
        ? `; overlapping targets: ${collision.overlapPaths.join(", ")}`
        : "";
      return `${collision.courseId} (${collision.mode})${overlap}`;
    });
    const mustIsolate = collisions.some((collision) => collision.requiresIsolation);
    super(
      `Another course is in progress on this branch: ${details.join("; ")}. ${
        mustIsolate
          ? "Target areas overlap or cannot be confirmed; use --worktree before starting."
          : "Choose --continue-on-branch or --worktree before starting."
      }`,
    );
    this.name = "CourseCollisionError";
  }
}

function normalizedTarget(projectRoot: string, target: string): string {
  const absolute = resolve(projectRoot, target).replace(/[\\/]+$/, "");
  return process.platform === "win32" ? absolute.toLowerCase() : absolute;
}

function targetOverlap(left: string, right: string): boolean {
  return left === right || left.startsWith(`${right}${sep}`) || right.startsWith(`${left}${sep}`);
}

async function loadStoredCourse(
  projectRoot: string,
  courseId: string,
  state: ProgressState,
): Promise<CourseSpec | undefined> {
  if (state.active_course_path) {
    try {
      const course = await loadSpec(state.active_course_path);
      if (course.id === courseId) return course;
    } catch {
      // Fall back to the installed course discovery path.
    }
  }
  const files = await discoverCourseFiles(resolve(projectRoot, ".speclearn", "specs"));
  for (const file of files) {
    try {
      const course = await loadSpec(file);
      if (course.id === courseId) return course;
    } catch {
      continue;
    }
  }
  return undefined;
}

export async function findCourseCollisions(
  projectRoot: string,
  course: CourseSpec,
  mode: "sandbox" | "workspace" | "chaos",
): Promise<CourseCollision[]> {
  const store = await readAllProgress(projectRoot);
  if (!store) return [];

  const currentTargets = course.modules.flatMap((module) => module.target_files ?? []);
  const branch = await currentGitBranch(projectRoot);
  const collisions: CourseCollision[] = [];
  for (const [courseId, state] of Object.entries(store.courses)) {
    if (
      courseId === course.id ||
      (state.sandbox.branch && branch && state.sandbox.branch !== branch) ||
      !state.modules.some((module) => module.status !== "completed" && module.status !== "skipped")
    ) {
      continue;
    }
    const otherCourse = await loadStoredCourse(projectRoot, courseId, state);
    const otherMode = state.mode ?? otherCourse?.mode ?? "sandbox";
    const otherTargets = otherCourse?.modules.flatMap((module) => module.target_files ?? []) ?? [];
    const overlaps = currentTargets.flatMap((current) =>
      otherTargets
        .filter((other) =>
          targetOverlap(
            normalizedTarget(projectRoot, current),
            normalizedTarget(projectRoot, other),
          ),
        )
        .map((other) => `${current} ↔ ${other}`),
    );
    const sharedMode = mode !== "sandbox" || otherMode !== "sandbox";
    const unknownTargets =
      sharedMode && (currentTargets.length === 0 || otherTargets.length === 0);
    if (sharedMode || overlaps.length > 0) {
      collisions.push({
        courseId,
        mode: otherMode,
        overlapPaths: [...new Set(overlaps)],
        requiresIsolation: overlaps.length > 0 || unknownTargets,
      });
    }
  }
  return collisions;
}
