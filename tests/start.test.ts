import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { startCourse } from "../src/sandbox/start.js";
import { CourseCollisionError } from "../src/sandbox/collisions.js";
import { progressPath, readAllProgress, readProgress, writeProgress } from "../src/state/progress.js";

const prerequisiteCourse = `schema_version: "1.0"
id: prerequisite-course
title: Prerequisite Course
author: SpecLearn Team
tier: official
level: beginner
estimated_hours: 1
mode: workspace
modules:
  - id: foundation
    title: Foundation
    universal_concepts: [Testing]
    arch_context: [Node.js]
    prerequisites: []
    verification:
      test_command: node -e "process.exit(0)"
      rubric_checks: [Foundation tests pass]
  - id: advanced
    title: Advanced
    universal_concepts: [Testing]
    arch_context: [Node.js]
    prerequisites: [foundation]
    verification:
      test_command: node -e "process.exit(0)"
      rubric_checks: [Advanced tests pass]
`;

function courseWithTarget(
  id: string,
  target: string,
  mode: "sandbox" | "workspace" | "chaos" = "workspace",
): string {
  return prerequisiteCourse
    .replaceAll("prerequisite-course", id)
    .replace("mode: workspace", `mode: ${mode}`)
    .replace("    title: Foundation\n", `    title: Foundation\n    target_files: [${target}]\n`);
}

describe("course start state", () => {
  it("initializes new modules with unverified initial-test evidence", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-start-initial-failure-"));
    const coursePath = join(root, "course.course.yaml");
    try {
      await writeFile(coursePath, prerequisiteCourse, "utf8");

      const result = await startCourse(root, coursePath, { mode: "workspace" });
      expect(result.showCourseIntro).toBe(true);
      expect(result.progress.course_intro_due).toBe(true);

      const state = await readProgress(root);
      expect(state?.modules.map((module) => module.initial_failure_verified)).toEqual([
        false,
        false,
      ]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("does not invent initial-test evidence for a legacy completion", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-start-legacy-completion-"));
    const coursePath = join(root, "course.course.yaml");
    try {
      await writeFile(coursePath, prerequisiteCourse, "utf8");
      await writeProgress(root, {
        active_course_id: "prerequisite-course",
        active_course_path: coursePath,
        sandbox: {},
        modules: [
          {
            id: "foundation",
            status: "completed",
            test_file_sha256: { "tests/foundation.test.js": "legacy-hash" },
            verification_signature: "legacy-signature",
            completed_at: "2026-11-19T12:00:00.000Z",
          },
          { id: "advanced", status: "available" },
        ],
      });

      await startCourse(root, coursePath, { mode: "workspace" });

      const state = await readProgress(root);
      expect(state?.modules.find((module) => module.id === "foundation")?.status).toBe("completed");
      expect(state?.modules.find((module) => module.id === "foundation")?.initial_failure_verified).toBeUndefined();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("locks descendants when a prerequisite checksum is invalid", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-start-invalidated-"));
    const coursePath = join(root, "course.course.yaml");
    try {
      await writeFile(coursePath, prerequisiteCourse, "utf8");
      await writeProgress(root, {
        active_course_id: "prerequisite-course",
        active_course_path: coursePath,
        sandbox: {},
        modules: [
          { id: "foundation", status: "available" },
          { id: "advanced", status: "available" },
        ],
      });

      const before = await readProgress(root);
      const foundationChecksum = before?.modules.find((module) => module.id === "foundation")?.state_checksum;
      const progressFile = progressPath(root);
      const stateSource = await readFile(progressFile, "utf8");
      await writeFile(
        progressFile,
        stateSource.replace('"status": "available"', '"status": "completed"'),
        "utf8",
      );

      await startCourse(root, coursePath, { mode: "workspace" });

      const after = await readProgress(root);
      expect(after?.modules.find((module) => module.id === "foundation")?.status).toBe("invalidated");
      expect(after?.modules.find((module) => module.id === "foundation")?.state_checksum).toBe(
        foundationChecksum,
      );
      expect(after?.modules.find((module) => module.id === "advanced")?.status).toBe("locked");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("retains first-start history when resuming and switching between courses", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-start-history-"));
    const coursePath = join(root, "course.course.yaml");
    const secondCourse = prerequisiteCourse.replaceAll(
      "prerequisite-course",
      "second-course",
    );
    try {
      await writeFile(coursePath, prerequisiteCourse, "utf8");
      const firstStart = await startCourse(root, coursePath, { mode: "sandbox" });
      expect(firstStart.courseStart).toEqual({ isNewCourse: true, isFirstCourse: true });

      const resumed = await startCourse(root, coursePath, { mode: "sandbox" });
      expect(resumed.courseStart).toEqual({ isNewCourse: false, isFirstCourse: false });

      await writeFile(coursePath, secondCourse, "utf8");
      const switched = await startCourse(root, coursePath, { mode: "sandbox" });
      expect(switched.courseStart).toEqual({ isNewCourse: true, isFirstCourse: false });
      expect(switched.progress.course_start_history).toEqual({
        first_course_id: "prerequisite-course",
        started_course_ids: ["prerequisite-course", "second-course"],
      });

      await writeFile(coursePath, prerequisiteCourse, "utf8");
      const returned = await startCourse(root, coursePath, { mode: "sandbox" });
      expect(returned.courseStart.isNewCourse).toBe(false);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("infers the active course as already started for legacy progress", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-start-legacy-history-"));
    const coursePath = join(root, "course.course.yaml");
    try {
      await writeFile(
        coursePath,
        prerequisiteCourse.replaceAll("prerequisite-course", "new-course"),
        "utf8",
      );
      await writeProgress(root, {
        active_course_id: "legacy-course",
        sandbox: {},
        modules: [{ id: "legacy-module", status: "available" }],
      });

      const result = await startCourse(root, coursePath, { mode: "sandbox" });

      expect(result.courseStart).toEqual({ isNewCourse: true, isFirstCourse: false });
      expect(result.progress.course_start_history).toEqual({
        first_course_id: "legacy-course",
        started_course_ids: ["legacy-course", "new-course"],
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("resolves configured briefing modes and per-start overrides", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-start-intro-modes-"));
    const coursePath = join(root, "course.course.yaml");
    const configPath = join(root, ".speclearn", "config.json");
    try {
      await mkdir(join(root, ".speclearn"), { recursive: true });
      await writeFile(coursePath, prerequisiteCourse, "utf8");
      await writeFile(configPath, JSON.stringify({ course_intro: "new-course" }), "utf8");

      expect((await startCourse(root, coursePath, { mode: "sandbox" })).showCourseIntro).toBe(true);
      expect((await startCourse(root, coursePath, { mode: "sandbox" })).showCourseIntro).toBe(false);

      await writeFile(configPath, JSON.stringify({ course_intro: "first-time" }), "utf8");
      await writeFile(
        coursePath,
        prerequisiteCourse.replaceAll("prerequisite-course", "second-course"),
        "utf8",
      );
      expect((await startCourse(root, coursePath, { mode: "sandbox" })).showCourseIntro).toBe(false);

      await writeFile(configPath, JSON.stringify({ course_intro: "never" }), "utf8");
      await writeFile(
        coursePath,
        prerequisiteCourse.replaceAll("prerequisite-course", "third-course"),
        "utf8",
      );
      expect((await startCourse(root, coursePath, { mode: "sandbox" })).showCourseIntro).toBe(false);
      expect(
        (await startCourse(root, coursePath, { mode: "sandbox", intro: true })).showCourseIntro,
      ).toBe(true);

      await writeFile(configPath, JSON.stringify({ course_intro: "new-course" }), "utf8");
      await writeFile(
        coursePath,
        prerequisiteCourse.replaceAll("prerequisite-course", "fourth-course"),
        "utf8",
      );
      expect(
        (await startCourse(root, coursePath, { mode: "sandbox", intro: false })).showCourseIntro,
      ).toBe(false);
      expect((await readProgress(root, "fourth-course"))?.course_intro_due).toBe(false);
      expect(JSON.parse(await readFile(configPath, "utf8")).course_intro).toBe("new-course");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("shows first-time introductions only for the repository's first course", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-start-first-time-"));
    const coursePath = join(root, "course.course.yaml");
    try {
      await mkdir(join(root, ".speclearn"), { recursive: true });
      await writeFile(join(root, ".speclearn", "config.json"), JSON.stringify({
        course_intro: "first-time",
      }), "utf8");
      await writeFile(coursePath, prerequisiteCourse, "utf8");

      expect((await startCourse(root, coursePath, { mode: "sandbox" })).showCourseIntro).toBe(true);
      expect((await startCourse(root, coursePath, { mode: "sandbox" })).showCourseIntro).toBe(false);

      await writeFile(
        coursePath,
        prerequisiteCourse.replaceAll("prerequisite-course", "second-course"),
        "utf8",
      );
      expect((await startCourse(root, coursePath, { mode: "sandbox" })).showCourseIntro).toBe(false);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("uses separate sandbox roots for concurrent courses", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-start-course-sandboxes-"));
    const coursePath = join(root, "course.course.yaml");
    try {
      await writeFile(coursePath, prerequisiteCourse.replace("mode: workspace", "mode: sandbox"), "utf8");
      const first = await startCourse(root, coursePath);
      await writeFile(coursePath, prerequisiteCourse.replaceAll("prerequisite-course", "second-course").replace("mode: workspace", "mode: sandbox"), "utf8");
      const second = await startCourse(root, coursePath);

      expect(first.sandbox.path).toContain(".speclearn");
      expect(first.sandbox.path).toContain("sandbox");
      expect(first.sandbox.path).toContain("prerequisite-course");
      expect(second.sandbox.path).toContain("second-course");
      expect(first.sandbox.path).not.toBe(second.sandbox.path);
      expect(Object.keys((await readAllProgress(root))?.courses ?? {}).sort()).toEqual([
        "prerequisite-course",
        "second-course",
      ]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("warns before shared workspace courses and blocks overlapping targets", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-start-collisions-"));
    const firstPath = join(root, "first.course.yaml");
    const secondPath = join(root, "second.course.yaml");
    const thirdPath = join(root, "third.course.yaml");
    try {
      await writeFile(firstPath, courseWithTarget("first-course", "src/one.ts"), "utf8");
      await startCourse(root, firstPath);

      await writeFile(secondPath, courseWithTarget("second-course", "src/two.ts"), "utf8");
      await expect(startCourse(root, secondPath)).rejects.toBeInstanceOf(CourseCollisionError);
      await expect(
        startCourse(root, secondPath, { collisionResolution: "continue-on-branch" }),
      ).resolves.toMatchObject({ courseId: "second-course" });

      await writeFile(thirdPath, courseWithTarget("third-course", "src/one.ts"), "utf8");
      await expect(startCourse(root, thirdPath)).rejects.toMatchObject({
        collisions: expect.arrayContaining([
          expect.objectContaining({ requiresIsolation: true }),
        ]),
      });
      await expect(
        startCourse(root, thirdPath, { collisionResolution: "continue-on-branch" }),
      ).rejects.toBeInstanceOf(CourseCollisionError);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("checks chaos collisions and reports failed worktree isolation before recording progress", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-start-chaos-collisions-"));
    const firstPath = join(root, "first.course.yaml");
    const secondPath = join(root, "second.course.yaml");
    const thirdPath = join(root, "third.course.yaml");
    try {
      await writeFile(firstPath, courseWithTarget("first-course", "src/one.ts"), "utf8");
      await startCourse(root, firstPath);

      await writeFile(secondPath, courseWithTarget("second-course", "src/two.ts", "chaos"), "utf8");
      await expect(startCourse(root, secondPath)).rejects.toBeInstanceOf(CourseCollisionError);
      await expect(
        startCourse(root, secondPath, { collisionResolution: "continue-on-branch" }),
      ).resolves.toMatchObject({ mode: "chaos" });

      await writeFile(thirdPath, courseWithTarget("third-course", "src/one.ts", "chaos"), "utf8");
      await expect(
        startCourse(root, thirdPath, { collisionResolution: "worktree" }),
      ).rejects.toThrow("not inside a Git repository");
      expect(Object.keys((await readAllProgress(root))?.courses ?? {}).sort()).toEqual([
        "first-course",
        "second-course",
      ]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
