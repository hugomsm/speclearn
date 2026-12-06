import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import { z } from "zod";
import type { CourseModule } from "../schema/course-spec.js";

export const moduleStatusSchema = z.enum([
  "locked",
  "available",
  "in_progress",
  "invalidated",
  "skipped",
  "skipped_mastered",
  "completed",
]);

export const progressModuleSchema = z.object({
  id: z.string().min(1),
  status: moduleStatusSchema,
  test_file_sha256: z.record(z.string()).optional(),
  verification_signature: z.string().min(1).optional(),
  completed_at: z.string().datetime().optional(),
  state_updated_at: z.string().datetime().optional(),
  state_checksum: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  skipped_at: z.string().datetime().optional(),
  skip_reason: z.string().optional(),
  initial_failure_verified: z.boolean().optional(),
});

export const progressStateSchema = z.object({
  active_course_id: z.string().nullable().default(null),
  active_course_path: z.string().optional(),
  course_intro_due: z.boolean().optional(),
  course_start_history: z
    .object({
      first_course_id: z.string().nullable(),
      started_course_ids: z.array(z.string()),
    })
    .optional(),
  mode: z.enum(["sandbox", "workspace", "chaos"]).optional(),
  sandbox: z
    .object({
      branch: z.string().optional(),
      path: z.string().optional(),
    })
    .default({}),
  modules: z.array(progressModuleSchema).default([]),
});

const courseStartHistorySchema = z.object({
  first_course_id: z.string().nullable(),
  started_course_ids: z.array(z.string()),
});

export const progressStoreSchema = z.object({
  courses: z.record(z.string(), progressStateSchema).default({}),
  course_start_history: courseStartHistorySchema.optional(),
});

export type ProgressState = z.infer<typeof progressStateSchema>;
export type ProgressModule = z.infer<typeof progressModuleSchema>;
export type ProgressStore = z.infer<typeof progressStoreSchema>;

export class CourseSelectionRequiredError extends Error {
  constructor(readonly courseIds: string[]) {
    super(`Select a course ID. Available courses: ${courseIds.join(", ")}`);
    this.name = "CourseSelectionRequiredError";
  }
}

function stateChecksumPayload(module: ProgressModule, courseId?: string): Record<string, unknown> {
  return {
    ...(courseId ? { course_id: courseId } : {}),
    id: module.id,
    status: module.status,
    state_updated_at: module.state_updated_at,
    ...(module.test_file_sha256
      ? {
          test_file_sha256: Object.fromEntries(
            Object.entries(module.test_file_sha256).sort(([left], [right]) =>
              left.localeCompare(right),
            ),
          ),
        }
      : {}),
    ...(module.verification_signature !== undefined
      ? { verification_signature: module.verification_signature }
      : {}),
    ...(module.completed_at !== undefined ? { completed_at: module.completed_at } : {}),
    ...(module.skipped_at !== undefined ? { skipped_at: module.skipped_at } : {}),
    ...(module.skip_reason !== undefined ? { skip_reason: module.skip_reason } : {}),
    ...(module.initial_failure_verified !== undefined
      ? { initial_failure_verified: module.initial_failure_verified }
      : {}),
  };
}

export function calculateStateChecksum(module: ProgressModule, courseId?: string): string {
  return createHash("sha256")
    .update(JSON.stringify(stateChecksumPayload(module, courseId)))
    .digest("hex");
}

export function reconcilePrerequisiteAvailability(
  courseModules: CourseModule[],
  modules: ProgressModule[],
): ProgressModule[] {
  const reconciled = [...modules];
  let changed = true;

  while (changed) {
    changed = false;
    for (const courseModule of courseModules) {
      const stateIndex = reconciled.findIndex((module) => module.id === courseModule.id);
      const state = reconciled[stateIndex];
      if (!state || state.status === "invalidated") {
        continue;
      }

      const prerequisitesMet = courseModule.prerequisites.every((prerequisite) => {
        const prerequisiteState = reconciled.find((module) => module.id === prerequisite);
        return (
          prerequisiteState?.status === "completed" ||
          prerequisiteState?.status === "skipped"
        );
      });

      let nextStatus: ProgressModule["status"] = state.status;
      if (!prerequisitesMet) {
        if (
          state.status === "completed" ||
          state.status === "skipped" ||
          state.status === "skipped_mastered"
        ) {
          nextStatus = "invalidated";
        } else if (state.status === "available" || state.status === "in_progress") {
          nextStatus = "locked";
        }
      } else if (state.status === "locked") {
        nextStatus = "available";
      }

      if (nextStatus !== state.status) {
        reconciled[stateIndex] = { ...state, status: nextStatus };
        changed = true;
      }
    }
  }

  return reconciled;
}

function hasValidStateChecksum(module: ProgressModule, courseId?: string): boolean {
  return Boolean(
    module.state_updated_at &&
      module.state_checksum &&
      calculateStateChecksum(module, courseId) === module.state_checksum,
  );
}

function signAuthorizedModuleState(module: ProgressModule, courseId: string): ProgressModule {
  if (module.status === "invalidated" || hasValidStateChecksum(module, courseId)) {
    return module;
  }

  const timestamp = hasValidStateChecksum(module) ? module.state_updated_at : new Date().toISOString();
  const updated = { ...module, state_updated_at: timestamp };
  return { ...updated, state_checksum: calculateStateChecksum(updated, courseId) };
}

export function progressPath(projectRoot: string): string {
  return join(projectRoot, ".speclearn", "state", "progress.json");
}

async function readProgressStore(projectRoot: string): Promise<ProgressStore | null> {
  try {
    const source = await readFile(progressPath(projectRoot), "utf8");
    const data: unknown = JSON.parse(source);
    if (typeof data === "object" && data !== null && "courses" in data) {
      const parsed = progressStoreSchema.safeParse(data);
      if (!parsed.success) {
        throw new Error(`Invalid .speclearn/state/progress.json: ${parsed.error.message}`);
      }
      const courses = Object.fromEntries(
        Object.entries(parsed.data.courses).map(([courseId, course]) => [
          courseId,
          {
            ...course,
            active_course_id: courseId,
            modules: course.modules.map((module) =>
              hasValidStateChecksum(module, courseId)
                ? module
                : { ...module, status: "invalidated" as const },
            ),
          },
        ]),
      );
      return { courses, ...(parsed.data.course_start_history ? { course_start_history: parsed.data.course_start_history } : {}) };
    }
    const parsed = progressStateSchema.safeParse(data);
    if (!parsed.success) {
      throw new Error(`Invalid .speclearn/state/progress.json: ${parsed.error.message}`);
    }
    const legacy = parsed.data;
    const courseId = legacy.active_course_id;
    return {
      courses: courseId
        ? {
            [courseId]: {
              ...legacy,
              modules: legacy.modules.map((module) =>
                hasValidStateChecksum(module)
                  ? module
                  : { ...module, status: "invalidated" as const },
              ),
            },
          }
        : {},
      ...(legacy.course_start_history ? { course_start_history: legacy.course_start_history } : {}),
    };
  } catch (error) {
    if (error instanceof Error && "code" in error && (error as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

export async function readAllProgress(projectRoot: string): Promise<ProgressStore | null> {
  return readProgressStore(projectRoot);
}

export async function readProgress(
  projectRoot: string,
  courseId?: string,
): Promise<ProgressState | null> {
  const store = await readProgressStore(projectRoot);
  if (!store) {
    return null;
  }

  const courseIds = Object.keys(store.courses);
  const selectedCourseId = courseId ?? (courseIds.length === 1 ? courseIds[0] : undefined);
  if (!selectedCourseId) {
    if (courseIds.length > 1) {
      throw new CourseSelectionRequiredError(courseIds);
    }
    return progressStateSchema.parse({
      course_start_history: store.course_start_history,
      courses: undefined,
    });
  }

  const course = store.courses[selectedCourseId];
  if (!course) {
    return null;
  }
  return {
    ...course,
    active_course_id: selectedCourseId,
    ...(store.course_start_history ? { course_start_history: store.course_start_history } : {}),
  };
}

export async function writeProgress(projectRoot: string, state: ProgressState): Promise<void> {
  const completedWithoutEvidence = state.modules.find(
    (module) => module.status === "completed" && (!module.verification_signature || !module.test_file_sha256),
  );
  if (completedWithoutEvidence) {
    throw new Error(`Completed module ${completedWithoutEvidence.id} lacks verification evidence`);
  }
  const existing = (await readProgressStore(projectRoot)) ?? { courses: {} };
  const courseId = state.active_course_id;
  const courses = { ...existing.courses };
  if (courseId) {
    const courseState = Object.fromEntries(
      Object.entries(state).filter(
        ([key]) => key !== "active_course_id" && key !== "course_start_history",
      ),
    );
    courses[courseId] = progressStateSchema.parse({
      ...courseState,
      active_course_id: courseId,
      modules: state.modules.map((module) => signAuthorizedModuleState(module, courseId)),
    });
  }
  const history =
    state.course_start_history ?? existing.course_start_history;
  const parsed = progressStoreSchema.parse({
    courses: Object.fromEntries(
      Object.entries(courses).map(([id, course]) => {
        const courseState = Object.fromEntries(
          Object.entries(course).filter(
            ([key]) => key !== "active_course_id" && key !== "course_start_history",
          ),
        );
        return [
          id,
          {
            ...courseState,
            modules: course.modules.map((module) => signAuthorizedModuleState(module, id)),
          },
        ];
      }),
    ),
    ...(history ? { course_start_history: history } : {}),
  });
  const target = progressPath(projectRoot);
  await mkdir(dirname(target), { recursive: true });
  const temporary = `${target}.tmp-${randomUUID()}`;
  await writeFile(temporary, `${JSON.stringify(parsed, null, 2)}\n`, "utf8");
  await rename(temporary, target);
}

export async function createEmptyProgress(projectRoot: string): Promise<ProgressState> {
  const state = progressStateSchema.parse({});
  const target = progressPath(projectRoot);
  await mkdir(dirname(target), { recursive: true });
  const temporary = `${target}.tmp-${randomUUID()}`;
  await writeFile(temporary, `${JSON.stringify({ courses: {} }, null, 2)}\n`, "utf8");
  await rename(temporary, target);
  return state;
}

export function renderProgressBar(state: ProgressState, width = 24): string {
  if (state.modules.length === 0) {
    return `[${"-".repeat(width)}] 0% (0/0)`;
  }
  const completed = state.modules.filter((module) => module.status === "completed").length;
  const percent = Math.round((completed / state.modules.length) * 100);
  const filled = Math.round((completed / state.modules.length) * width);
  return `[${"#".repeat(filled)}${"-".repeat(width - filled)}] ${percent}% (${completed}/${state.modules.length})`;
}

export function renderDagStatus(state: ProgressState): string {
  if (!state.active_course_id) {
    return "No course is active. Run speclearn init and start a course.";
  }
  if (state.modules.length === 0) {
    return `${state.active_course_id}\n└── No modules available`;
  }

  const lines = [state.active_course_id];
  state.modules.forEach((module, index) => {
    const connector = index === state.modules.length - 1 ? "└──" : "├──";
    const evidence =
      module.status === "completed" && module.verification_signature
        ? " [verified]"
        : module.status === "skipped"
          ? " [skipped; not verified]"
          : module.status === "invalidated"
            ? " [unverified]"
            : "";
    lines.push(`${connector} ${module.id}: ${module.status}${evidence}`);
  });
  const invalidatedModules = state.modules
    .filter((module) => module.status === "invalidated")
    .map((module) => module.id);
  if (invalidatedModules.length > 0) {
    lines.push(
      `Unverified progress: run speclearn verify <module> --course ${state.active_course_id} or speclearn skip <module> --course ${state.active_course_id} for ${invalidatedModules.join(", ")}.`,
    );
  }
  return lines.join("\n");
}
