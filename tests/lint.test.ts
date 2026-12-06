import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { lintCourseFile } from "../src/lint/static.js";
import { checkInitialFailures } from "../src/lint/live.js";

function courseYaml(modules: string, extra = ""): string {
  return `schema_version: "1.0"
id: lint-course
title: Lint Course
author: SpecLearn Tests
tier: personal
level: beginner
estimated_hours: 1
${extra}modules:
${modules}`;
}

function moduleYaml(
  id: string,
  options: { prerequisites?: string[]; testFiles?: string[]; targetFiles?: string[]; command?: string } = {},
): string {
  const prerequisites = options.prerequisites ?? [];
  const testFiles = options.testFiles ?? [];
  const targetFiles = options.targetFiles ?? [];
  const command = options.command ?? "pnpm test";
  const targetLine = targetFiles.length ? `    target_files: [${targetFiles.join(", ")}]\n` : "";
  const testLine = testFiles.length ? `      test_files: [${testFiles.join(", ")}]\n` : "";
  return `  - id: ${id}
    title: ${id} module
    prerequisites: [${prerequisites.join(", ")}]
    universal_concepts: [Testing]
    arch_context: [Application]
${targetLine}    verification:
      test_command: '${command}'
${testLine}      rubric_checks: [Checks business behavior]
`;
}

describe("COURSE-SPEC static linter", () => {
  it("maps COURSE-SPEC 1.0 fields and warns when mode uses its schema default", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-lint-fields-"));
    const spec = join(root, "course.course.yaml");
    try {
      await writeFile(spec, courseYaml(moduleYaml("foundation")), "utf8");
      const result = await lintCourseFile(root, spec);
      expect(result.courseId).toBe("lint-course");
      expect(result.diagnostics).toContainEqual(
        expect.objectContaining({
          rule: "lint.course.mode_defaulted",
          severity: "warning",
        }),
      );
      expect(result.diagnostics).not.toContainEqual(
        expect.objectContaining({ rule: "lint.course.invalid_spec" }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  describe("COURSE-SPEC isolated initial test checks", () => {
    async function createLiveCourse(
      root: string,
      testCommand: string,
      targetFiles: string[] = ["src/implementation.js"],
      regressionCommand = 'node -e "process.exit(0)"',
    ): Promise<{ spec: string; statePath: string; sourcePath: string }> {
      const specDirectory = join(root, ".speclearn", "specs");
      const stateDirectory = join(root, ".speclearn", "state");
      await mkdir(specDirectory, { recursive: true });
      await mkdir(stateDirectory, { recursive: true });
      await mkdir(join(root, "src"), { recursive: true });
      await mkdir(join(root, "tests"), { recursive: true });
      const spec = join(specDirectory, "live.course.yaml");
      const statePath = join(stateDirectory, "progress.json");
      const sourcePath = join(root, "src", "implementation.js");
      await writeFile(statePath, '{"do_not_copy":true}\n', "utf8");
      await writeFile(sourcePath, "module.exports = true;\n", "utf8");
      await writeFile(join(root, "tests", "feature.test.js"), "assert(true);\n", "utf8");
      await writeFile(
        spec,
        `schema_version: "1.0"
id: live-course
title: Live Check
author: SpecLearn Tests
tier: personal
level: beginner
estimated_hours: 1
mode: workspace
modules:
  - id: feature
    title: Feature
    universal_concepts: [Testing]
    arch_context: [Application]
    target_files: [${targetFiles.join(", ")}]
    verification:
        test_command: '${testCommand.replace(/'/g, "''")}'
        test_files: [tests/feature.test.js]
        regression_command: '${regressionCommand.replace(/'/g, "''")}'
        rubric_checks: [Checks behavior]
`,
        "utf8",
      );
      return { spec, statePath, sourcePath };
    }

    it("runs only the test command after removing targets, without touching project state", async () => {
      const root = await mkdtemp(join(tmpdir(), "speclearn-lint-live-"));
      const testCommand =
        `node -e "const fs=require('fs');process.exit(fs.existsSync('src/implementation.js')||fs.existsSync('.speclearn/state/progress.json')?0:1)"`;
      const regressionMarker = join(root, "regression-ran.flag").replace(/\\/g, "/");
      const regressionCommand =
        `node -e "require('fs').writeFileSync(process.argv[1],'ran')" "${regressionMarker}"`;
      try {
        const { spec, statePath, sourcePath } = await createLiveCourse(
          root,
          testCommand,
          ["src/implementation.js"],
          regressionCommand,
        );
        const originalState = await readFile(statePath, "utf8");
        const result = await checkInitialFailures(root, spec);
        expect(result.checks).toEqual([
          expect.objectContaining({ module: "feature", status: "confirmed", exitCode: 1 }),
        ]);
        expect(result.diagnostics).toEqual([]);
        await expect(readFile(sourcePath, "utf8")).resolves.toBe("module.exports = true;\n");
        await expect(readFile(statePath, "utf8")).resolves.toBe(originalState);
        await expect(readFile(join(root, "regression-ran.flag"), "utf8")).rejects.toMatchObject({
          code: "ENOENT",
        });
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    });

    it("distinguishes passing suites, launch errors, and modules that cannot be isolated", async () => {
      const root = await mkdtemp(join(tmpdir(), "speclearn-lint-outcomes-"));
      try {
        const passing = await createLiveCourse(root, 'node -e "process.exit(0)"');
        const passingResult = await checkInitialFailures(root, passing.spec);
        expect(passingResult.checks[0]?.status).toBe("already_passing");
        expect(passingResult.diagnostics[0]?.rule).toBe("lint.baseline.already_passing");

        const launch = await createLiveCourse(root, "speclearn-command-that-does-not-exist");
        const launchResult = await checkInitialFailures(root, launch.spec);
        expect(launchResult.checks[0]?.status).toBe("launch_error");
        expect(launchResult.diagnostics[0]?.rule).toBe("lint.baseline.launch_error");

        const noTargets = await createLiveCourse(root, 'node -e "process.exit(1)"', []);
        const isolationResult = await checkInitialFailures(root, noTargets.spec);
        expect(isolationResult.checks[0]?.status).toBe("isolation_error");
        expect(isolationResult.diagnostics[0]?.rule).toBe("lint.baseline.isolation_error");
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    });

    it("reports temporary workspace cleanup failures", async () => {
      const root = await mkdtemp(join(tmpdir(), "speclearn-lint-cleanup-"));
      let leakedTemp: string | undefined;
      try {
        const { spec } = await createLiveCourse(root, 'node -e "process.exit(1)"');
        const result = await checkInitialFailures(root, spec, {
          makeTemporaryDirectory: async (prefix) => {
            leakedTemp = await mkdtemp(prefix);
            return leakedTemp;
          },
          removeTemporaryDirectory: async () => {
            throw new Error("forced cleanup failure");
          },
        });
        expect(result.checks[0]?.status).toBe("cleanup_error");
        expect(result.diagnostics[0]?.message).toContain("forced cleanup failure");
      } finally {
        if (leakedTemp) await rm(leakedTemp, { recursive: true, force: true });
        await rm(root, { recursive: true, force: true });
      }
    });
  });

  it("reports prerequisite ordering, malformed commands, and unsafe local references", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-lint-structure-"));
    const spec = join(root, "course.course.yaml");
    try {
      await mkdir(join(root, "src"), { recursive: true });
      await writeFile(
        spec,
        courseYaml(
          `${moduleYaml("later", {
            prerequisites: ["earlier"],
            targetFiles: ["../outside.ts"],
            command: 'pnpm test "tests/later.test.ts',
          })}${moduleYaml("earlier")}`,
          "mode: workspace\n",
        ),
        "utf8",
      );
      const result = await lintCourseFile(root, spec);
      expect(result.diagnostics).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ rule: "lint.module.prerequisite_order", module: "later" }),
          expect.objectContaining({ rule: "lint.command.invalid_syntax", module: "later" }),
          expect.objectContaining({ rule: "lint.reference.outside_project", module: "later" }),
        ]),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("marks missing target files scaffoldable and missing local test files as errors", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-lint-references-"));
    const spec = join(root, "course.course.yaml");
    try {
      await mkdir(join(root, "src"), { recursive: true });
      await writeFile(
        spec,
        courseYaml(moduleYaml("feature", {
          targetFiles: ["src/new-feature.ts"],
          testFiles: ["tests/missing.test.ts"],
        }), "mode: workspace\n"),
        "utf8",
      );
      const result = await lintCourseFile(root, spec);
      expect(result.diagnostics).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            rule: "lint.target.scaffoldable",
            severity: "warning",
            module: "feature",
          }),
          expect.objectContaining({
            rule: "lint.reference.test_file_missing",
            severity: "error",
            module: "feature",
          }),
        ]),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("reports remote references as unverifiable warnings instead of local missing-file errors", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-lint-remote-"));
    const spec = join(root, "course.course.yaml");
    try {
      await writeFile(
        spec,
        courseYaml(
          moduleYaml("remote", {
            targetFiles: ["src/feature.ts"],
            testFiles: ["tests/feature.test.ts"],
          }),
          `mode: workspace
context_sources:
  mandatory_adrs: [docs/adr/001-design.md]
  reference_repo: https://example.com/course
`,
        ),
        "utf8",
      );
      const result = await lintCourseFile(root, spec);
      expect(result.diagnostics.filter((entry) => entry.rule === "lint.reference.remote_unavailable"))
        .toHaveLength(3);
      expect(result.diagnostics).not.toContainEqual(
        expect.objectContaining({ rule: "lint.reference.test_file_missing" }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("warns for empty, assertion-free, and placeholder test files with useful locations", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-lint-test-quality-"));
    const spec = join(root, "course.course.yaml");
    const testPaths = [
      "tests/empty.test.ts",
      "tests/no-assertions.test.ts",
      "tests/placeholder.test.ts",
    ];
    try {
      await mkdir(join(root, "tests"), { recursive: true });
      await writeFile(join(root, testPaths[0]!), "", "utf8");
      await writeFile(join(root, testPaths[1]!), 'it("runs", () => {});\n', "utf8");
      await writeFile(join(root, testPaths[2]!), 'expect(true).toBe(true);\n', "utf8");
      await writeFile(
        spec,
        courseYaml(
          moduleYaml("quality", { testFiles: testPaths }),
          "mode: workspace\n",
        ),
        "utf8",
      );

      const result = await lintCourseFile(root, spec);
      expect(result.diagnostics).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            rule: "lint.test.empty_file",
            module: "quality",
            file: join("tests", "empty.test.ts"),
          }),
          expect.objectContaining({
            rule: "lint.test.no_assertions",
            module: "quality",
            file: join("tests", "no-assertions.test.ts"),
          }),
          expect.objectContaining({
            rule: "lint.test.placeholder_assertion",
            module: "quality",
            file: join("tests", "placeholder.test.ts"),
            line: 1,
          }),
        ]),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("does not modify course or project files during static linting", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-lint-readonly-"));
    const spec = join(root, "course.course.yaml");
    const source = courseYaml(moduleYaml("foundation"), "mode: workspace\n");
    try {
      await writeFile(spec, source, "utf8");
      await lintCourseFile(root, spec);
      await expect(readFile(spec, "utf8")).resolves.toBe(source);
      await expect(readFile(join(root, "src", "new-feature.ts"), "utf8")).rejects.toMatchObject({
        code: "ENOENT",
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
