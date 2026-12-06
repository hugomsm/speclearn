import { mkdtemp, readFile, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  verifyAllModules,
  verifyInitialFailure,
  verifyModule,
} from "../src/commands/verify.js";
import { createVerificationSignature, sha256File } from "../src/security/integrity.js";
import { skipModule } from "../src/sandbox/skip.js";
import {
  progressPath,
  writeProgress,
  readProgress,
  renderDagStatus,
} from "../src/state/progress.js";

const validCourse = `schema_version: "1.0"
id: verify-course
title: Verification Course
author: SpecLearn Team
tier: official
level: beginner
estimated_hours: 1
modules:
  - id: module-one
    title: Module One
    universal_concepts: [Testing]
    arch_context: [Node.js]
    verification:
      test_command: node -e "process.exit(0)"
      test_files:
        - tests/module-one.test.js
      rubric_checks:
        - Uses a passing assertion
`;

describe("deterministic verification", () => {
  it("records initial test-failure evidence and snapshots only feature test files", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-initial-failure-"));
    const failingCourse = validCourse
      .replace('node -e "process.exit(0)"', 'node -e "process.exit(1)"')
      .replace(
        "      rubric_checks:",
        '      regression_command: node -e "process.exit(1)"\n      rubric_checks:',
      );

    try {
      await writeFile(join(root, "course.course.yaml"), failingCourse, "utf8");
      await import("node:fs/promises").then((fs) => fs.mkdir(join(root, "tests"), { recursive: true }));
      await writeFile(join(root, "tests", "module-one.test.js"), "assert(false);\n", "utf8");
      await writeProgress(root, {
        active_course_id: "verify-course",
        active_course_path: join(root, "course.course.yaml"),
        sandbox: {},
        modules: [{ id: "module-one", status: "available", initial_failure_verified: false }],
      });

      const result = await verifyInitialFailure(root, "module-one");
      expect(result.outcome).toBe("confirmed");
      expect(result.message).toBe("Confirmed module tests fail before implementation begins.");
      expect(result.exitCode).toBe(0);

      const state = await readProgress(root);
      expect(state?.modules[0]?.initial_failure_verified).toBe(true);
      expect(Object.keys(state?.modules[0]?.test_file_sha256 ?? {})).toContain(
        "tests/module-one.test.js",
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects tests that already pass without recording initial failure evidence", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-initial-tests-pass-"));

    try {
      await writeFile(join(root, "course.course.yaml"), validCourse, "utf8");
      await import("node:fs/promises").then((fs) => fs.mkdir(join(root, "tests"), { recursive: true }));
      await writeFile(join(root, "tests", "module-one.test.js"), "assert(true);\n", "utf8");
      await writeProgress(root, {
        active_course_id: "verify-course",
        active_course_path: join(root, "course.course.yaml"),
        sandbox: {},
        modules: [{ id: "module-one", status: "available", initial_failure_verified: false }],
      });

      const result = await verifyInitialFailure(root, "module-one");
      expect(result.outcome).toBe("already_passing");
      expect(result.message).toBe(
        "Test suite already passes with no code written—strengthen test assertions before starting.",
      );
      expect(result.exitCode).toBe(1);
      expect((await readProgress(root))?.modules[0]?.initial_failure_verified).toBe(false);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("distinguishes a test-command launch error from an initial test failure", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-initial-launch-error-"));
    const missingCommandCourse = validCourse.replace(
      'node -e "process.exit(0)"',
      "speclearn-command-does-not-exist",
    );

    try {
      await writeFile(join(root, "course.course.yaml"), missingCommandCourse, "utf8");
      await import("node:fs/promises").then((fs) => fs.mkdir(join(root, "tests"), { recursive: true }));
      await writeFile(join(root, "tests", "module-one.test.js"), "assert(true);\n", "utf8");
      await writeProgress(root, {
        active_course_id: "verify-course",
        active_course_path: join(root, "course.course.yaml"),
        sandbox: {},
        modules: [{ id: "module-one", status: "available", initial_failure_verified: false }],
      });

      const result = await verifyInitialFailure(root, "module-one");
      expect(result.outcome).toBe("launch_error");
      expect(result.message).toContain("Could not launch module test command");
      expect(result.exitCode).toBe(1);
      expect((await readProgress(root))?.modules[0]?.initial_failure_verified).toBe(false);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("blocks normal verification without valid initial test-failure evidence", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-verification-gate-"));

    try {
      await writeFile(join(root, "course.course.yaml"), validCourse, "utf8");
      await writeProgress(root, {
        active_course_id: "verify-course",
        active_course_path: join(root, "course.course.yaml"),
        sandbox: {},
        modules: [{ id: "module-one", status: "available", initial_failure_verified: false }],
      });

      const missing = await verifyModule(root, "module-one");
      expect(missing.completed).toBe(false);
      expect(missing.preconditionError).toContain("verify module-one --baseline");

      const source = await readFile(progressPath(root), "utf8");
      await writeFile(
        progressPath(root),
        source.replace('"initial_failure_verified": false', '"initial_failure_verified": true'),
        "utf8",
      );
      const tampered = await verifyModule(root, "module-one");
      expect(tampered.completed).toBe(false);
      expect(tampered.preconditionError).toContain("verify module-one --baseline");
      expect((await readProgress(root))?.modules[0]?.status).toBe("invalidated");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("continues to verify legacy completed modules without inventing initial evidence", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-legacy-completion-"));
    const legacyCourse = validCourse.replace(
      "      test_files:\n        - tests/module-one.test.js\n",
      "",
    );

    try {
      await writeFile(join(root, "course.course.yaml"), legacyCourse, "utf8");
      await writeProgress(root, {
        active_course_id: "verify-course",
        active_course_path: join(root, "course.course.yaml"),
        sandbox: {},
        modules: [{
          id: "module-one",
          status: "completed",
          test_file_sha256: {},
          verification_signature: "legacy-signature",
          completed_at: "2026-11-19T12:00:00.000Z",
        }],
      });

      const result = await verifyModule(root, "module-one");
      expect(result.completed).toBe(true);
      expect((await readProgress(root))?.modules[0]?.initial_failure_verified).toBeUndefined();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("snapshots test files during the first verification and completes a passing module", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-verify-"));

    try {
      await writeFile(join(root, "course.course.yaml"), validCourse, "utf8");
      const testDirectory = join(root, "tests");
      await import("node:fs/promises").then((fs) => fs.mkdir(testDirectory, { recursive: true }));
      await writeFile(join(root, "tests", "module-one.test.js"), "assert(true);\n", "utf8");

      await writeProgress(root, {
        active_course_id: "verify-course",
        active_course_path: join(root, "course.course.yaml"),
        sandbox: {},
        modules: [{ id: "module-one", status: "available", initial_failure_verified: true }],
      });

      const result = await verifyModule(root, "module-one");
      expect(result.completed).toBe(true);
      expect(result.exitCode).toBe(0);
      expect(result.verificationSignature).toBe(createVerificationSignature("verify-course", "module-one", 'node -e "process.exit(0)"', 0));

      const state = await readProgress(root);
      expect(state?.modules[0]?.status).toBe("completed");
      expect(Object.keys(state?.modules[0]?.test_file_sha256 ?? {})).toContain("tests/module-one.test.js");
      expect(state?.modules[0]?.verification_signature).toBe(result.verificationSignature);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("blocks verification when test files are modified or empty", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-integrity-"));

    try {
      await writeFile(join(root, "course.course.yaml"), validCourse, "utf8");
      await import("node:fs/promises").then((fs) => fs.mkdir(join(root, "tests"), { recursive: true }));
      await writeFile(join(root, "tests", "module-one.test.js"), "assert(true);\n", "utf8");

      await writeProgress(root, {
        active_course_id: "verify-course",
        active_course_path: join(root, "course.course.yaml"),
        sandbox: {},
        modules: [{ id: "module-one", status: "available", initial_failure_verified: true }],
      });

      const initial = await verifyModule(root, "module-one");
      expect(initial.completed).toBe(true);
      await writeFile(join(root, "tests", "module-one.test.js"), "assert(false);\n", "utf8");

      const modified = await verifyModule(root, "module-one");
      expect(modified.completed).toBe(false);
      expect(modified.integrityErrors.join("\n")).toContain("changed since it was snapshotted");

      await unlink(join(root, "tests", "module-one.test.js"));
      const missing = await verifyModule(root, "module-one");
      expect(missing.completed).toBe(false);
      expect(missing.integrityErrors.join("\n")).toContain("ENOENT");

      await writeFile(join(root, "tests", "module-one.test.js"), "", "utf8");
      const empty = await verifyModule(root, "module-one");
      expect(empty.completed).toBe(false);
      expect(empty.integrityErrors.join("\n")).toContain("empty");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects direct completed state without verification evidence", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-direct-edit-"));

    try {
      await expect(writeProgress(root, {
        active_course_id: "verify-course",
        sandbox: {},
        modules: [{ id: "module-one", status: "completed" }],
      })).rejects.toThrow();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("does not mark a module completed when test command fails", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-failing-"));

    try {
      const failingCourse = validCourse.replace('node -e "process.exit(0)"', 'node -e "process.exit(1)"');
      await writeFile(join(root, "course.course.yaml"), failingCourse, "utf8");
      await import("node:fs/promises").then((fs) => fs.mkdir(join(root, "tests"), { recursive: true }));
      await writeFile(join(root, "tests", "module-one.test.js"), "assert(true);\n", "utf8");

      await writeProgress(root, {
        active_course_id: "verify-course",
        active_course_path: join(root, "course.course.yaml"),
        sandbox: {},
        modules: [{ id: "module-one", status: "available", initial_failure_verified: true }],
      });
      const result = await verifyModule(root, "module-one");
      expect(result.completed).toBe(false);
      expect(result.exitCode).not.toBe(0);

      const state = await readProgress(root);
      expect(state?.modules[0]?.status).not.toBe("completed");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("returns a SHA-256 digest for a real test file", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-hash-"));
    try {
      const file = join(root, "test.js");
      await writeFile(file, "assert(true);\n", "utf8");
      const hash = await sha256File(file);
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("blocks module completion when regression_command fails", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-regression-"));

    try {
      const regressionCourse = `schema_version: "1.0"
id: regression-course
title: Regression Course
author: SpecLearn Team
tier: official
level: beginner
estimated_hours: 1
mode: workspace
modules:
  - id: feature-module
    title: Feature Module
    universal_concepts: [Testing]
    arch_context: [Node.js]
    verification:
      test_command: node -e "process.exit(0)"
      rubric_checks:
        - Feature passes tests
      regression_command: node -e "process.exit(1)"
`;
      await writeFile(join(root, "course.course.yaml"), regressionCourse, "utf8");

      await writeProgress(root, {
        active_course_id: "regression-course",
        active_course_path: join(root, "course.course.yaml"),
        sandbox: {},
        modules: [{ id: "feature-module", status: "available", initial_failure_verified: true }],
      });

      const result = await verifyModule(root, "feature-module");
      expect(result.completed).toBe(false);
      expect(result.exitCode).toBe(0); // feature tests passed
      expect(result.regressionExitCode).not.toBe(0); // regression failed

      const state = await readProgress(root);
      expect(state?.modules[0]?.status).not.toBe("completed");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("audits completed modules, preserves skips, invalidates failures, and returns a failing result", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-course-audit-"));
    const course = `schema_version: "1.0"
id: audit-course
title: Audit Course
author: SpecLearn Team
tier: official
level: beginner
estimated_hours: 1
mode: workspace
modules:
  - id: passing
    title: Passing
    universal_concepts: [Testing]
    arch_context: [Node.js]
    verification:
      test_command: node -e "process.exit(0)"
      test_files: [tests/passing.test.js]
      rubric_checks: [Passes]
  - id: test-fails
    title: Test Fails
    universal_concepts: [Testing]
    arch_context: [Node.js]
    verification:
      test_command: node -e "process.exit(+require('fs').existsSync('test-fail.flag'))"
      test_files: [tests/test-fails.test.js]
      rubric_checks: [Passes]
  - id: regression-fails
    title: Regression Fails
    universal_concepts: [Testing]
    arch_context: [Node.js]
    verification:
      test_command: node -e "process.exit(0)"
      test_files: [tests/regression-fails.test.js]
      rubric_checks: [Passes]
      regression_command: node -e "process.exit(+require('fs').existsSync('regression-fail.flag'))"
  - id: hash-fails
    title: Hash Fails
    universal_concepts: [Testing]
    arch_context: [Node.js]
    verification:
      test_command: node -e "process.exit(0)"
      test_files: [tests/hash-fails.test.js]
      rubric_checks: [Passes]
  - id: dependent-module
    title: Dependent
    prerequisites: [test-fails]
    universal_concepts: [Testing]
    arch_context: [Node.js]
    verification:
      test_command: node -e "process.exit(0)"
      test_files: [tests/dependent-module.test.js]
      rubric_checks: [Passes]
  - id: skipped-module
    title: Skipped
    universal_concepts: [Testing]
    arch_context: [Node.js]
    verification:
      test_command: node -e "process.exit(1)"
      test_files: [tests/skipped-module.test.js]
      rubric_checks: [Passes]
`;

    try {
      const coursePath = join(root, "course.course.yaml");
      await writeFile(coursePath, course, "utf8");
      const testDirectory = join(root, "tests");
      await import("node:fs/promises").then((fs) => fs.mkdir(testDirectory, { recursive: true }));
      const moduleIds = [
        "passing",
        "test-fails",
        "regression-fails",
        "hash-fails",
        "dependent-module",
        "skipped-module",
      ];
      for (const moduleId of moduleIds) {
        await writeFile(join(testDirectory, `${moduleId}.test.js`), "assert(true);\n", "utf8");
      }

      await writeProgress(root, {
        active_course_id: "audit-course",
        active_course_path: coursePath,
        sandbox: {},
        modules: moduleIds.map((id) => ({
          id,
          status: "available" as const,
          initial_failure_verified: true,
        })),
      });
      for (const moduleId of moduleIds.slice(0, -1)) {
        const verification = await verifyModule(root, moduleId);
        expect(verification.completed).toBe(true);
      }
      await skipModule(root, "skipped-module");

      const beforeSkip = (await readProgress(root))?.modules.find((module) => module.id === "skipped-module");
      await writeFile(join(root, "test-fail.flag"), "", "utf8");
      await writeFile(join(root, "regression-fail.flag"), "", "utf8");
      await writeFile(join(testDirectory, "hash-fails.test.js"), "assert(false);\n", "utf8");

      const audit = await verifyAllModules(root);
      expect(audit.exitCode).toBe(1);
      expect(audit.modules).toEqual([
        { moduleId: "passing", status: "completed" },
        { moduleId: "test-fails", status: "invalidated", reason: "Test command exited with code 1." },
        { moduleId: "regression-fails", status: "invalidated", reason: "Regression command exited with code 1." },
        expect.objectContaining({ moduleId: "hash-fails", status: "invalidated" }),
        {
          moduleId: "dependent-module",
          status: "invalidated",
          reason: "A prerequisite was invalidated during the audit.",
        },
        { moduleId: "skipped-module", status: "skipped" },
      ]);

      const afterAudit = await readProgress(root);
      expect(afterAudit?.modules.find((module) => module.id === "passing")?.status).toBe("completed");
      expect(afterAudit?.modules.find((module) => module.id === "test-fails")?.status).toBe("invalidated");
      expect(afterAudit?.modules.find((module) => module.id === "regression-fails")?.status).toBe("invalidated");
      expect(afterAudit?.modules.find((module) => module.id === "hash-fails")?.status).toBe("invalidated");
      expect(afterAudit?.modules.find((module) => module.id === "dependent-module")?.status).toBe("invalidated");
      expect(afterAudit?.modules.find((module) => module.id === "skipped-module")).toEqual(beforeSkip);
      expect(renderDagStatus(afterAudit!)).toContain("skipped; not verified");
      expect(renderDagStatus(afterAudit!)).toContain("dependent-module: invalidated");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("audits same-named modules only in the selected course", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-course-scoped-audit-"));
    const specsRoot = join(root, ".speclearn", "specs");
    const firstPath = join(specsRoot, "course-one.course.yaml");
    const secondPath = join(specsRoot, "course-two.course.yaml");
    const courseDocument = (id: string, exitCode: number) => `schema_version: "1.0"
id: ${id}
title: ${id}
author: SpecLearn Tests
tier: personal
level: beginner
estimated_hours: 1
mode: workspace
modules:
  - id: shared-module
    title: Shared Module
    universal_concepts: [Testing]
    arch_context: [Node.js]
    verification:
      test_command: node -e "process.exit(${exitCode})"
      rubric_checks: [Course-specific behavior passes]
`;
    try {
      await import("node:fs/promises").then((fs) => fs.mkdir(specsRoot, { recursive: true }));
      await writeFile(firstPath, courseDocument("course-one", 0), "utf8");
      await writeFile(secondPath, courseDocument("course-two", 1), "utf8");
      const completedModule = {
        id: "shared-module",
        status: "completed" as const,
        test_file_sha256: {},
        verification_signature: "verified",
        completed_at: new Date().toISOString(),
      };
      await writeProgress(root, {
        active_course_id: "course-one",
        active_course_path: firstPath,
        mode: "workspace",
        sandbox: {},
        modules: [completedModule],
      });
      await writeProgress(root, {
        active_course_id: "course-two",
        active_course_path: secondPath,
        mode: "workspace",
        sandbox: {},
        modules: [completedModule],
      });

      const firstAudit = await verifyAllModules(root, "course-one");
      expect(firstAudit.exitCode).toBe(0);
      expect((await readProgress(root, "course-one"))?.modules[0]?.status).toBe("completed");
      expect((await readProgress(root, "course-two"))?.modules[0]?.status).toBe("completed");

      const secondAudit = await verifyAllModules(root, "course-two");
      expect(secondAudit.exitCode).toBe(1);
      expect((await readProgress(root, "course-two"))?.modules[0]?.status).toBe("invalidated");
      expect((await readProgress(root, "course-one"))?.modules[0]?.status).toBe("completed");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("runs a sandbox course verification from its own execution directory", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-course-execution-root-"));
    const sandboxRoot = join(root, ".speclearn", "sandbox", "sandbox-course");
    const coursePath = join(root, "sandbox-course.course.yaml");
    try {
      await import("node:fs/promises").then((fs) => fs.mkdir(sandboxRoot, { recursive: true }));
      await writeFile(join(sandboxRoot, "sandbox-marker.txt"), "course-specific\n", "utf8");
      await writeFile(coursePath, `schema_version: "1.0"
id: sandbox-course
title: Sandbox Course
author: SpecLearn Tests
tier: personal
level: beginner
estimated_hours: 1
mode: sandbox
modules:
  - id: module-one
    title: Module One
    universal_concepts: [Testing]
    arch_context: [Node.js]
    verification:
      test_command: node -e "require('node:fs').accessSync('sandbox-marker.txt')"
      rubric_checks: [The sandbox marker is available]
`, "utf8");
      await writeProgress(root, {
        active_course_id: "sandbox-course",
        active_course_path: coursePath,
        mode: "sandbox",
        sandbox: { path: sandboxRoot },
        modules: [{ id: "module-one", status: "available", initial_failure_verified: true }],
      });

      const result = await verifyModule(root, "module-one", "sandbox-course");
      expect(result.completed).toBe(true);
      expect((await readProgress(root, "sandbox-course"))?.modules[0]?.status).toBe("completed");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
