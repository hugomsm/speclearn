import { loadSpec } from "../parser/load-spec.js";
import {
  readProgress,
  reconcilePrerequisiteAvailability,
  writeProgress,
  type ProgressState,
} from "../state/progress.js";

export async function skipModule(
  projectRoot: string,
  moduleId: string,
  reason?: string,
  courseId?: string,
): Promise<ProgressState> {
  const state = await readProgress(projectRoot, courseId);
  if (!state) {
    throw new Error(`No progress found${courseId ? ` for course "${courseId}"` : ""}. Run speclearn start <course> first.`);
  }
  if (!state.active_course_path) {
    throw new Error("The active course path is unavailable. Run speclearn start <course> first.");
  }

  const module = state.modules.find((item) => item.id === moduleId);
  if (!module) {
    throw new Error(`Module "${moduleId}" was not found${state.active_course_id ? ` in course "${state.active_course_id}"` : ""}.`);
  }

  const course = await loadSpec(state.active_course_path);
  if (course.id !== state.active_course_id) {
    throw new Error("The active course path does not match the active course in progress state.");
  }
  if (!course.modules.some((courseModule) => courseModule.id === moduleId)) {
    throw new Error(`Module "${moduleId}" was not found in course "${course.id}".`);
  }

  const normalizedReason = reason?.trim();
  const updatedModules = state.modules.map((item) => {
    if (item.id !== moduleId) {
      return item;
    }

    return {
      id: item.id,
      status: "skipped" as const,
      skipped_at: new Date().toISOString(),
      ...(normalizedReason ? { skip_reason: normalizedReason } : {}),
    };
  });

  const updated: ProgressState = {
    ...state,
    modules: reconcilePrerequisiteAvailability(course.modules, updatedModules),
  };
  await writeProgress(projectRoot, updated);
  return updated;
}
