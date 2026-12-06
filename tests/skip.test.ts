import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { skipModule } from "../src/sandbox/skip.js";
import { calculateStateChecksum, readProgress, writeProgress } from "../src/state/progress.js";

const skipCourse = `schema_version: "1.0"
id: skip-course
title: Skip Course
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
    verification:
      test_command: node -e "process.exit(0)"
      rubric_checks: [Foundation tests pass]
  - id: advanced
    title: Advanced
    prerequisites: [foundation]
    universal_concepts: [Testing]
    arch_context: [Node.js]
    verification:
      test_command: node -e "process.exit(0)"
      rubric_checks: [Advanced tests pass]
`;

describe("audited module skips", () => {
  it("records the reason and checksum and unlocks eligible modules", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-skip-reason-"));
    const coursePath = join(root, "course.course.yaml");
    try {
      await writeFile(coursePath, skipCourse, "utf8");
      await writeProgress(root, {
        active_course_id: "skip-course",
        active_course_path: coursePath,
        sandbox: {},
        modules: [
          { id: "foundation", status: "available" },
          { id: "advanced", status: "locked" },
        ],
      });

      await skipModule(root, "foundation", "Already comfortable with this topic");

      const state = await readProgress(root);
      const skipped = state?.modules.find((module) => module.id === "foundation");
      if (!skipped) {
        throw new Error("Expected the skipped module to remain in progress state");
      }
      expect(skipped?.status).toBe("skipped");
      expect(skipped?.skipped_at).toBeDefined();
      expect(skipped?.skip_reason).toBe("Already comfortable with this topic");
      expect(skipped?.verification_signature).toBeUndefined();
      expect(skipped?.state_checksum).toBe(calculateStateChecksum(skipped, "skip-course"));
      expect(state?.modules.find((module) => module.id === "advanced")?.status).toBe("available");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("records a valid skip without inventing a reason", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-skip-no-reason-"));
    const coursePath = join(root, "course.course.yaml");
    try {
      await writeFile(coursePath, skipCourse, "utf8");
      await writeProgress(root, {
        active_course_id: "skip-course",
        active_course_path: coursePath,
        sandbox: {},
        modules: [{ id: "foundation", status: "available" }],
      });

      await skipModule(root, "foundation");

      const skipped = (await readProgress(root))?.modules[0];
      expect(skipped?.status).toBe("skipped");
      expect(skipped?.skip_reason).toBeUndefined();
      expect(skipped?.state_checksum).toBeDefined();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
