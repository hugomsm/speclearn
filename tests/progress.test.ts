import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CourseSelectionRequiredError,
  calculateStateChecksum,
  createEmptyProgress,
  progressPath,
  progressStateSchema,
  readAllProgress,
  readProgress,
  renderDagStatus,
  renderProgressBar,
  writeProgress,
} from "../src/state/progress.js";

describe("SpecLearn progress state", () => {
  it("creates and reads a valid empty state", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-progress-"));
    try {
      await createEmptyProgress(root);
      const state = await readProgress(root);
      expect(state?.active_course_id).toBeNull();
      expect(state?.modules).toEqual([]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("validates module statuses and hashes", () => {
    expect(progressStateSchema.safeParse({
      active_course_id: "typescript-basics",
      mode: "workspace",
      sandbox: { branch: "learning/typescript-basics", path: "./sandbox" },
      modules: [{
        id: "types-and-values",
        status: "completed",
        test_file_sha256: { "tests/types.test.ts": "abc123" },
        verification_signature: "verified-signature",
        completed_at: "2026-11-19T12:00:00.000Z",
      }],
    }).success).toBe(true);

    expect(progressStateSchema.safeParse({
      mode: "invalid-mode",
      modules: [],
    }).success).toBe(false);

    expect(progressStateSchema.safeParse({
      modules: [{ id: "broken", status: "unknown" }],
    }).success).toBe(false);
  });

  it("renders progress and DAG status for active and inactive courses", () => {
    const active = progressStateSchema.parse({
      active_course_id: "typescript-basics",
      modules: [
        { id: "types-and-values", status: "completed" },
        { id: "basics", status: "skipped" },
        { id: "legacy", status: "invalidated" },
        { id: "generics", status: "available" },
      ],
    });

    expect(renderProgressBar(active)).toContain("25% (1/4)");
    expect(renderDagStatus(active)).toContain("typescript-basics");
    expect(renderDagStatus(active)).toContain("basics: skipped [skipped; not verified]");
    expect(renderDagStatus(active)).toContain("speclearn verify <module> --course typescript-basics");
    expect(renderDagStatus(active)).toContain("generics: available");

    const inactive = progressStateSchema.parse({});
    expect(renderDagStatus(inactive)).toContain("No course is active");
  });

  it("writes state atomically and preserves state fields", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-progress-write-"));
    try {
      await writeProgress(root, progressStateSchema.parse({
        active_course_id: "typescript-basics",
        sandbox: { branch: "learning/typescript-basics" },
        modules: [{ id: "types", status: "in_progress" }],
      }));

      const state = await readProgress(root);
      expect(state?.sandbox.branch).toBe("learning/typescript-basics");
      expect(state?.modules[0]?.status).toBe("in_progress");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("adds a deterministic checksum to newly written module state", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-progress-checksum-"));
    try {
      await writeProgress(root, {
        active_course_id: "typescript-basics",
        modules: [{ id: "types", status: "available" }],
        sandbox: {},
      });

      const state = await readProgress(root);
      const module = state?.modules[0];
      if (!module) {
        throw new Error("Expected the module to be present in progress state");
      }
      expect(module?.status).toBe("available");
      expect(module?.state_updated_at).toBeDefined();
      expect(module.state_checksum).toBe(calculateStateChecksum(module, "typescript-basics"));
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("checksums initial test-failure evidence without inventing it for completed legacy state", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-progress-initial-failure-"));
    try {
      const stateWithoutEvidence = {
        id: "new-module",
        status: "available" as const,
        state_updated_at: "2026-11-19T12:00:00.000Z",
      };
      expect(calculateStateChecksum(stateWithoutEvidence)).not.toBe(
        calculateStateChecksum({ ...stateWithoutEvidence, initial_failure_verified: false }),
      );

      await writeProgress(root, {
        active_course_id: "legacy-course",
        sandbox: {},
        modules: [{
          id: "legacy-completed",
          status: "completed",
          test_file_sha256: { "tests/legacy.test.ts": "legacy-hash" },
          verification_signature: "legacy-signature",
          completed_at: "2026-11-19T12:00:00.000Z",
        }],
      });

      const legacy = await readProgress(root);
      expect(legacy?.modules[0]?.status).toBe("completed");
      expect(legacy?.modules[0]?.initial_failure_verified).toBeUndefined();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("invalidates edited and legacy module entries without changing the file on read", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-progress-invalidated-"));
    const file = progressPath(root);
    try {
      await writeProgress(root, {
        active_course_id: "typescript-basics",
        modules: [{ id: "types", status: "available" }],
        sandbox: {},
      });

      const validSource = await readFile(file, "utf8");
      const editedSource = validSource.replace('"status": "available"', '"status": "in_progress"');
      await writeFile(file, editedSource, "utf8");

      const edited = await readProgress(root);
      expect(edited?.modules[0]?.status).toBe("invalidated");
      await expect(readFile(file, "utf8")).resolves.toBe(editedSource);
      if (!edited?.modules[0]) {
        throw new Error("Expected the edited module to remain available for recovery");
      }
      const originalChecksum = edited.modules[0].state_checksum;
      await writeProgress(root, { ...edited, active_course_path: "other-course.course.yaml" });
      const afterUnrelatedWrite = await readProgress(root);
      if (!afterUnrelatedWrite) {
        throw new Error("Expected progress state to remain available");
      }
      expect(afterUnrelatedWrite?.modules[0]?.status).toBe("invalidated");
      expect(afterUnrelatedWrite?.modules[0]?.state_checksum).toBe(originalChecksum);
      expect(renderDagStatus(afterUnrelatedWrite)).toContain("speclearn verify <module>");

      const legacySource = `${JSON.stringify({
        active_course_id: "typescript-basics",
        modules: [{ id: "legacy", status: "available" }],
      })}\n`;
      await writeFile(file, legacySource, "utf8");

      const legacy = await readProgress(root);
      expect(legacy?.modules[0]?.status).toBe("invalidated");
      await expect(readFile(file, "utf8")).resolves.toBe(legacySource);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("stores course entries independently and requires an explicit selection when ambiguous", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-progress-multicourse-"));
    try {
      await writeProgress(root, {
        active_course_id: "course-one",
        active_course_path: "course-one.course.yaml",
        modules: [{ id: "shared-module", status: "available" }],
        sandbox: { path: ".speclearn/sandbox/course-one" },
      });
      await writeProgress(root, {
        active_course_id: "course-two",
        active_course_path: "course-two.course.yaml",
        modules: [{ id: "shared-module", status: "available" }],
        sandbox: { path: ".speclearn/sandbox/course-two" },
      });

      const store = await readAllProgress(root);
      expect(Object.keys(store?.courses ?? {}).sort()).toEqual(["course-one", "course-two"]);
      await expect(readProgress(root)).rejects.toBeInstanceOf(CourseSelectionRequiredError);
      expect((await readProgress(root, "course-one"))?.modules[0]?.status).toBe("available");
      expect((await readProgress(root, "course-two"))?.modules[0]?.status).toBe("available");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("invalidates a checksum copied into another course", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-progress-course-checksum-"));
    try {
      await writeProgress(root, {
        active_course_id: "course-one",
        modules: [{ id: "shared-module", status: "available" }],
        sandbox: {},
      });
      const raw = JSON.parse(await readFile(progressPath(root), "utf8")) as {
        courses: Record<string, { modules: Array<Record<string, unknown>> }>;
      };
      raw.courses["course-two"] = {
        ...raw.courses["course-one"]!,
        modules: [...raw.courses["course-one"]!.modules],
      };
      await writeFile(progressPath(root), `${JSON.stringify(raw)}\n`, "utf8");

      expect((await readProgress(root, "course-one"))?.modules[0]?.status).toBe("available");
      expect((await readProgress(root, "course-two"))?.modules[0]?.status).toBe("invalidated");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("migrates legacy progress only on a state write without trusting unsigned modules", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-progress-migrate-"));
    try {
      const legacy = {
        active_course_id: "legacy-course",
        active_course_path: "legacy.course.yaml",
        modules: [{ id: "foundation", status: "available" }],
      };
      await mkdir(dirname(progressPath(root)), { recursive: true });
      await writeFile(progressPath(root), `${JSON.stringify(legacy)}\n`, "utf8");

      const loaded = await readProgress(root, "legacy-course");
      expect(loaded?.modules[0]?.status).toBe("invalidated");
      await writeProgress(root, loaded!);

      const persisted = JSON.parse(await readFile(progressPath(root), "utf8")) as {
        active_course_id?: string;
        courses: Record<string, { modules: Array<{ status: string }> }>;
      };
      expect(persisted.active_course_id).toBeUndefined();
      expect(persisted.courses["legacy-course"]?.modules[0]?.status).toBe("invalidated");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
