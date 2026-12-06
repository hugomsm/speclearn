import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { startCourse } from "../src/sandbox/start.js";
import { progressPath, readProgress, writeProgress } from "../src/state/progress.js";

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
      const firstStart = await startCourse(root, coursePath, { mode: "workspace" });
      expect(firstStart.courseStart).toEqual({ isNewCourse: true, isFirstCourse: true });

      const resumed = await startCourse(root, coursePath, { mode: "workspace" });
      expect(resumed.courseStart).toEqual({ isNewCourse: false, isFirstCourse: false });

      await writeFile(coursePath, secondCourse, "utf8");
      const switched = await startCourse(root, coursePath, { mode: "workspace" });
      expect(switched.courseStart).toEqual({ isNewCourse: true, isFirstCourse: false });
      expect(switched.progress.course_start_history).toEqual({
        first_course_id: "prerequisite-course",
        started_course_ids: ["prerequisite-course", "second-course"],
      });

      await writeFile(coursePath, prerequisiteCourse, "utf8");
      const returned = await startCourse(root, coursePath, { mode: "workspace" });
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

      const result = await startCourse(root, coursePath, { mode: "workspace" });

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

      expect((await startCourse(root, coursePath, { mode: "workspace" })).showCourseIntro).toBe(true);
      expect((await startCourse(root, coursePath, { mode: "workspace" })).showCourseIntro).toBe(false);

      await writeFile(configPath, JSON.stringify({ course_intro: "first-time" }), "utf8");
      await writeFile(
        coursePath,
        prerequisiteCourse.replaceAll("prerequisite-course", "second-course"),
        "utf8",
      );
      expect((await startCourse(root, coursePath, { mode: "workspace" })).showCourseIntro).toBe(false);

      await writeFile(configPath, JSON.stringify({ course_intro: "never" }), "utf8");
      await writeFile(
        coursePath,
        prerequisiteCourse.replaceAll("prerequisite-course", "third-course"),
        "utf8",
      );
      expect((await startCourse(root, coursePath, { mode: "workspace" })).showCourseIntro).toBe(false);
      expect(
        (await startCourse(root, coursePath, { mode: "workspace", intro: true })).showCourseIntro,
      ).toBe(true);

      await writeFile(configPath, JSON.stringify({ course_intro: "new-course" }), "utf8");
      await writeFile(
        coursePath,
        prerequisiteCourse.replaceAll("prerequisite-course", "fourth-course"),
        "utf8",
      );
      expect(
        (await startCourse(root, coursePath, { mode: "workspace", intro: false })).showCourseIntro,
      ).toBe(false);
      expect((await readProgress(root))?.course_intro_due).toBe(false);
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

      expect((await startCourse(root, coursePath, { mode: "workspace" })).showCourseIntro).toBe(true);
      expect((await startCourse(root, coursePath, { mode: "workspace" })).showCourseIntro).toBe(false);

      await writeFile(
        coursePath,
        prerequisiteCourse.replaceAll("prerequisite-course", "second-course"),
        "utf8",
      );
      expect((await startCourse(root, coursePath, { mode: "workspace" })).showCourseIntro).toBe(false);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
