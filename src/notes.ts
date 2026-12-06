import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { readProgress } from "./state/progress.js";

export interface CourseNotes {
  courseId: string;
  notes: string;
}

export async function readCourseNotes(
  projectRoot: string,
  requestedCourseId?: string,
): Promise<CourseNotes> {
  let courseId = requestedCourseId;
  if (courseId === undefined) {
    const progress = await readProgress(projectRoot);
    if (!progress?.active_course_id) {
      throw new Error(
        "No active course found. Provide a course ID: speclearn notes <course-id>.",
      );
    }
    courseId = progress.active_course_id;
  }

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(courseId)) {
    throw new Error(`Invalid course ID "${courseId}". Use a kebab-case course ID.`);
  }

  const notesPath = join(projectRoot, ".speclearn", "notes", `${courseId}.md`);
  try {
    return { courseId, notes: await readFile(notesPath, "utf8") };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error(`No notes found for ${courseId}. Expected: ${notesPath}`);
    }
    throw error;
  }
}
