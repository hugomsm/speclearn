import { describe, expect, it, vi } from "vitest";
import * as clack from "@clack/prompts";
import { BANNER, createCli, main, VERSION } from "../src/cli.js";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readProgress, writeProgress } from "../src/state/progress.js";
import { verifyModule } from "../src/commands/verify.js";

describe("speclearn CLI", () => {
  const lintSpec = (id: string, includeMode = true) => `schema_version: "1.0"
id: ${id}
title: ${id} course
author: SpecLearn Tests
tier: personal
level: beginner
estimated_hours: 1
${includeMode ? "mode: workspace\n" : ""}modules:
  - id: foundation
    title: Foundation
    universal_concepts: [Testing]
    arch_context: [Application]
    verification:
      test_command: pnpm test
      rubric_checks: [Checks business behavior]
`;

  it("exposes CLI identity and version", () => {
    const program = createCli();

    expect(program.name()).toBe("speclearn");
    expect(program.description()).toContain("Spec-Driven Learning");
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+/);
  });

  it("renders a banner and provides Commander help", () => {
    const program = createCli();
    const help = program.helpInformation();

    expect(BANNER.length).toBeGreaterThan(20);
    expect(help).toContain("Usage:");
    expect(help).toContain("--help");
  });

  it("registers init, status, and validate commands", () => {
    const program = createCli();
    const commandNames = program.commands.map((command) => command.name());

    expect(commandNames).toContain("init");
    expect(commandNames).toContain("status");
    expect(commandNames).toContain("start");
    expect(commandNames).toContain("skip");
    expect(commandNames).toContain("validate");
    expect(commandNames).toContain("verify");
    expect(commandNames).toContain("config");
    expect(commandNames).toContain("notes");
    expect(commandNames).toContain("add");
    expect(commandNames).toContain("list");
    expect(commandNames).toContain("lint");
    expect(commandNames).not.toContain("lock-tests");
    expect(program.commands.find((command) => command.name() === "validate")?.helpInformation()).toContain("<path>");
    expect(program.commands.find((command) => command.name() === "verify")?.helpInformation()).toContain("--all");
    expect(program.commands.find((command) => command.name() === "verify")?.helpInformation()).toContain("--baseline");
    expect(program.commands.find((command) => command.name() === "verify")?.helpInformation()).toContain("--course <course-id>");
    expect(program.commands.find((command) => command.name() === "skip")?.helpInformation()).toContain("--reason <text>");
    expect(program.commands.find((command) => command.name() === "skip")?.helpInformation()).toContain("--course <course-id>");
    expect(program.commands.find((command) => command.name() === "start")?.helpInformation()).toContain("--intro");
    expect(program.commands.find((command) => command.name() === "start")?.helpInformation()).toContain("--no-intro");
    expect(program.commands.find((command) => command.name() === "add")?.helpInformation()).toContain("--force");
    expect(program.commands.find((command) => command.name() === "list")?.helpInformation()).toContain("List installed courses");
    const lintHelp = program.commands.find((command) => command.name() === "lint")?.helpInformation();
    expect(lintHelp).toContain("[path-or-course-id]");
    expect(lintHelp).toContain("--strict");
    expect(lintHelp).toContain("--json");
    expect(lintHelp).toContain("--check-tests");
    expect(
      program.commands
        .find((command) => command.name() === "config")
        ?.commands.find((command) => command.name() === "set")
        ?.helpInformation(),
    ).toContain("new-course, first-time, never");
  });

  it("requires a course selection for ambiguous status and scopes explicit skips", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-cli-multicourse-"));
    const previousDirectory = process.cwd();
    const previousExitCode = process.exitCode;
    try {
      const specsRoot = join(root, ".speclearn", "specs");
      await mkdir(specsRoot, { recursive: true });
      const firstPath = join(specsRoot, "course-one.course.yaml");
      const secondPath = join(specsRoot, "course-two.course.yaml");
      await writeFile(firstPath, lintSpec("course-one"), "utf8");
      await writeFile(secondPath, lintSpec("course-two"), "utf8");
      await writeProgress(root, {
        active_course_id: "course-one",
        active_course_path: firstPath,
        sandbox: {},
        modules: [{ id: "foundation", status: "available" }],
      });
      await writeProgress(root, {
        active_course_id: "course-two",
        active_course_path: secondPath,
        sandbox: {},
        modules: [{ id: "foundation", status: "available" }],
      });

      process.chdir(root);
      process.exitCode = undefined;
      await main(["node", "speclearn", "status"]);
      expect(process.exitCode).toBe(1);

      process.exitCode = undefined;
      await main(["node", "speclearn", "skip", "foundation", "--course", "course-two", "--reason", "Known topic"]);
      expect(process.exitCode).toBeUndefined();
      expect((await readProgress(root, "course-one"))?.modules[0]?.status).toBe("available");
      expect((await readProgress(root, "course-two"))?.modules[0]?.status).toBe("skipped");
      expect((await readProgress(root, "course-two"))?.modules[0]?.skip_reason).toBe("Known topic");
    } finally {
      process.chdir(previousDirectory);
      process.exitCode = previousExitCode;
      await rm(root, { recursive: true, force: true });
    }
  });

  it("installs a local course with add and lists it without changing progress", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-cli-library-"));
    const source = join(root, "shared-course.course.yaml");
    const previousDirectory = process.cwd();
    const previousExitCode = process.exitCode;
    const listMessages = vi.spyOn(clack.log, "message").mockImplementation(() => {});
    try {
      await writeFile(source, lintSpec("shared-course"), "utf8");
      process.chdir(root);
      process.exitCode = undefined;

      await createCli().parseAsync(["node", "speclearn", "add", source]);
      await createCli().parseAsync(["node", "speclearn", "list"]);

      expect(process.exitCode).toBeUndefined();
      expect(listMessages).toHaveBeenCalledOnce();
      expect(listMessages.mock.calls[0]?.[0]).toContain("shared-course — shared-course course");
      await expect(
        readFile(join(root, ".speclearn", "specs", "shared-course", "shared-course.course.yaml"), "utf8"),
      ).resolves.toContain("id: shared-course");
      await expect(readFile(join(root, ".speclearn", "state", "progress.json"), "utf8")).rejects.toMatchObject({
        code: "ENOENT",
      });
    } finally {
      process.chdir(previousDirectory);
      process.exitCode = previousExitCode;
      listMessages.mockRestore();
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects conflicting course introduction overrides", async () => {
    const previousExitCode = process.exitCode;
    try {
      await main([
        "node",
        "speclearn",
        "start",
        "course.course.yaml",
        "--intro",
        "--no-intro",
      ]);
      expect(process.exitCode).toBe(1);
    } finally {
      process.exitCode = previousExitCode;
    }
  });

  it("sets course_intro through config set and preserves other settings", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-cli-config-"));
    const previousDirectory = process.cwd();
    const previousExitCode = process.exitCode;
    try {
      process.chdir(root);
      await createCli().parseAsync([
        "node",
        "speclearn",
        "config",
        "set",
        "course_intro",
        "first-time",
      ]);
      expect(JSON.parse(await readFile(join(root, ".speclearn", "config.json"), "utf8"))).toEqual({
        course_intro: "first-time",
      });

      await writeFile(
        join(root, ".speclearn", "config.json"),
        JSON.stringify({ course_intro: "first-time", unrelated: true }),
        "utf8",
      );
      await createCli().parseAsync(["node", "speclearn", "config", "set", "course_intro", "never"]);
      expect(JSON.parse(await readFile(join(root, ".speclearn", "config.json"), "utf8"))).toEqual({
        course_intro: "never",
        unrelated: true,
      });

      await createCli().parseAsync(["node", "speclearn", "config", "set", "course_intro", "invalid"]);
      expect(process.exitCode).toBe(1);
      expect(JSON.parse(await readFile(join(root, ".speclearn", "config.json"), "utf8")).course_intro).toBe(
        "never",
      );
    } finally {
      process.chdir(previousDirectory);
      process.exitCode = previousExitCode;
      await rm(root, { recursive: true, force: true });
    }
  });

  it("sets recap preferences and synchronizes the notes ignore rule", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-cli-recap-config-"));
    const previousDirectory = process.cwd();
    const previousExitCode = process.exitCode;
    try {
      process.chdir(root);
      await createCli().parseAsync(["node", "speclearn", "config", "set", "auto_recap", "false"]);
      await createCli().parseAsync(["node", "speclearn", "config", "set", "track_notes", "false"]);
      expect(JSON.parse(await readFile(join(root, ".speclearn", "config.json"), "utf8"))).toEqual({
        auto_recap: false,
        track_notes: false,
      });
      expect(await readFile(join(root, ".gitignore"), "utf8")).toContain(".speclearn/notes/");

      await createCli().parseAsync(["node", "speclearn", "config", "set", "track_notes", "true"]);
      expect(await readFile(join(root, ".gitignore"), "utf8")).not.toContain("# SpecLearn managed notes:start");
      expect(JSON.parse(await readFile(join(root, ".speclearn", "config.json"), "utf8")).track_notes).toBe(
        true,
      );
    } finally {
      process.chdir(previousDirectory);
      process.exitCode = previousExitCode;
      await rm(root, { recursive: true, force: true });
    }
  });

  it("prints notes for the active course or a selected course", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-cli-notes-"));
    const previousDirectory = process.cwd();
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      await writeProgress(root, {
        active_course_id: "active-course",
        sandbox: {},
        modules: [],
      });
      await mkdir(join(root, ".speclearn", "notes"), { recursive: true });
      await writeFile(join(root, ".speclearn", "notes", "active-course.md"), "Active course recap");
      await writeFile(join(root, ".speclearn", "notes", "other-course.md"), "Selected course recap");
      process.chdir(root);

      await createCli().parseAsync(["node", "speclearn", "notes"]);
      await createCli().parseAsync(["node", "speclearn", "notes", "other-course"]);

      expect(log).toHaveBeenNthCalledWith(1, "Active course recap");
      expect(log).toHaveBeenNthCalledWith(2, "Selected course recap");
    } finally {
      log.mockRestore();
      process.chdir(previousDirectory);
      await rm(root, { recursive: true, force: true });
    }
  });

  it("reports missing notes and requires a course ID when no course is active", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-cli-notes-missing-"));
    const previousDirectory = process.cwd();
    const previousExitCode = process.exitCode;
    try {
      process.chdir(root);
      await createCli().parseAsync(["node", "speclearn", "notes", "missing-course"]);
      expect(process.exitCode).toBe(1);

      process.exitCode = undefined;
      await createCli().parseAsync(["node", "speclearn", "notes"]);
      expect(process.exitCode).toBe(1);
    } finally {
      process.chdir(previousDirectory);
      process.exitCode = previousExitCode;
      await rm(root, { recursive: true, force: true });
    }
  });

  it("lints selected paths and course IDs and returns strict warning exit codes", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-cli-lint-"));
    const previousDirectory = process.cwd();
    const previousExitCode = process.exitCode;
    try {
      const specs = join(root, ".speclearn", "specs", "nested");
      await mkdir(specs, { recursive: true });
      await writeFile(join(specs, "lint-course.course.yaml"), lintSpec("lint-course", false), "utf8");
      process.chdir(root);

      await createCli().parseAsync([
        "node",
        "speclearn",
        "lint",
        join(specs, "lint-course.course.yaml"),
      ]);
      expect(process.exitCode ?? 0).toBe(0);

      await createCli().parseAsync(["node", "speclearn", "lint", "lint-course"]);
      expect(process.exitCode ?? 0).toBe(0);

      process.exitCode = undefined;
      await createCli().parseAsync(["node", "speclearn", "lint", "lint-course", "--strict"]);
      expect(process.exitCode).toBe(1);
    } finally {
      process.chdir(previousDirectory);
      process.exitCode = previousExitCode;
      await rm(root, { recursive: true, force: true });
    }
  });

  it("discovers all local specs and emits clean JSON with ambiguity and empty results", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-cli-lint-json-"));
    const previousDirectory = process.cwd();
    const previousExitCode = process.exitCode;
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      const specs = join(root, ".speclearn", "specs");
      await mkdir(join(specs, "one"), { recursive: true });
      await mkdir(join(specs, "two"), { recursive: true });
      await writeFile(join(specs, "one", "same.course.yaml"), lintSpec("same", false), "utf8");
      await writeFile(
        join(specs, "two", "same.course.md"),
        `---\n${lintSpec("same", false)}---\n`,
        "utf8",
      );
      process.chdir(root);

      await createCli().parseAsync(["node", "speclearn", "lint", "--json"]);
      const report = JSON.parse(String(log.mock.calls[0]?.[0])) as {
        courses: unknown[];
        diagnostics: Array<{ rule: string }>;
        exitCode: number;
      };
      expect(report.courses).toHaveLength(2);
      expect(report.exitCode).toBe(0);
      expect(report.diagnostics).toEqual(
        expect.arrayContaining([expect.objectContaining({ rule: "lint.course.mode_defaulted" })]),
      );

      log.mockClear();
      process.exitCode = undefined;
      await createCli().parseAsync(["node", "speclearn", "lint", "same", "--json"]);
      const ambiguous = JSON.parse(String(log.mock.calls[0]?.[0])) as {
        diagnostics: Array<{ rule: string }>;
        exitCode: number;
      };
      expect(ambiguous.exitCode).toBe(1);
      expect(ambiguous.diagnostics[0]?.rule).toBe("lint.selector.invalid");

      await rm(specs, { recursive: true, force: true });
      log.mockClear();
      process.exitCode = undefined;
      await createCli().parseAsync(["node", "speclearn", "lint", "--json"]);
      const empty = JSON.parse(String(log.mock.calls[0]?.[0])) as {
        diagnostics: Array<{ message: string }>;
        exitCode: number;
      };
      expect(empty.exitCode).toBe(1);
      expect(empty.diagnostics[0]?.message).toContain("No COURSE-SPEC files found");
    } finally {
      log.mockRestore();
      process.chdir(previousDirectory);
      process.exitCode = previousExitCode;
      await rm(root, { recursive: true, force: true });
    }
  });

  it("includes isolated baseline outcomes in lint JSON when --check-tests is requested", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-cli-lint-live-"));
    const previousDirectory = process.cwd();
    const previousExitCode = process.exitCode;
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      const specs = join(root, ".speclearn", "specs");
      await mkdir(specs, { recursive: true });
      await mkdir(join(root, "src"), { recursive: true });
      await writeFile(join(root, "src", "implementation.js"), "module.exports = true;\n", "utf8");
      await writeFile(
        join(specs, "live.course.yaml"),
        `schema_version: "1.0"
id: live-course
title: Live Course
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
    target_files: [src/implementation.js]
    verification:
      test_command: 'node -e "process.exit(1)"'
      rubric_checks: [Checks behavior]
`,
        "utf8",
      );
      process.chdir(root);
      await createCli().parseAsync(["node", "speclearn", "lint", "live-course", "--check-tests", "--json"]);

      const report = JSON.parse(String(log.mock.calls[0]?.[0])) as {
        courses: Array<{ baselineChecks: Array<{ status: string }> }>;
        exitCode: number;
      };
      expect(report.courses[0]?.baselineChecks[0]?.status).toBe("confirmed");
      expect(report.exitCode).toBe(0);
      await expect(readFile(join(root, "src", "implementation.js"), "utf8")).resolves.toBe(
        "module.exports = true;\n",
      );
    } finally {
      log.mockRestore();
      process.chdir(previousDirectory);
      process.exitCode = previousExitCode;
      await rm(root, { recursive: true, force: true });
    }
  });

  it("accepts --reason and records a skip rather than completion", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-cli-skip-"));
    const previousDirectory = process.cwd();
    const coursePath = join(root, "course.course.yaml");
    const course = `schema_version: "1.0"
id: cli-skip-course
title: CLI Skip Course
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
      rubric_checks: [Tests pass]
`;

    try {
      await writeFile(coursePath, course, "utf8");
      await writeProgress(root, {
        active_course_id: "cli-skip-course",
        active_course_path: coursePath,
        sandbox: {},
        modules: [{ id: "foundation", status: "available", initial_failure_verified: true }],
      });
      process.chdir(root);
      await createCli().parseAsync([
        "node",
        "speclearn",
        "skip",
        "foundation",
        "--reason",
        "Already mastered",
      ]);

      const state = await readProgress(root);
      const module = state?.modules[0];
      expect(module?.status).toBe("skipped");
      expect(module?.status).not.toBe("completed");
      expect(module?.skip_reason).toBe("Already mastered");
    } finally {
      process.chdir(previousDirectory);
      await rm(root, { recursive: true, force: true });
    }
  });

  it("runs a course audit through verify --all and returns a failing exit status", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-cli-audit-"));
    const previousDirectory = process.cwd();
    const previousExitCode = process.exitCode;
    const coursePath = join(root, "course.course.yaml");
    const course = `schema_version: "1.0"
id: cli-audit-course
title: CLI Audit Course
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
      test_command: node -e "process.exit(+require('fs').existsSync('fail.flag'))"
      rubric_checks: [Tests pass]
`;

    try {
      await writeFile(coursePath, course, "utf8");
      await writeProgress(root, {
        active_course_id: "cli-audit-course",
        active_course_path: coursePath,
        sandbox: {},
        modules: [{ id: "foundation", status: "available", initial_failure_verified: true }],
      });
      expect((await verifyModule(root, "foundation")).completed).toBe(true);
      await writeFile(join(root, "fail.flag"), "", "utf8");

      process.chdir(root);
      await createCli().parseAsync(["node", "speclearn", "verify", "--all"]);

      expect(process.exitCode).toBe(1);
      expect((await readProgress(root))?.modules[0]?.status).toBe("invalidated");
    } finally {
      process.chdir(previousDirectory);
      process.exitCode = previousExitCode;
      await rm(root, { recursive: true, force: true });
    }
  });

  it("accepts verify <module> --baseline and records a confirmed initial failure", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-cli-baseline-"));
    const previousDirectory = process.cwd();
    const previousExitCode = process.exitCode;
    const coursePath = join(root, "course.course.yaml");
    const course = `schema_version: "1.0"
id: cli-baseline-course
title: CLI Baseline Course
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
      test_command: node -e "process.exit(1)"
      rubric_checks: [Tests pass]
`;

    try {
      await writeFile(coursePath, course, "utf8");
      await writeProgress(root, {
        active_course_id: "cli-baseline-course",
        active_course_path: coursePath,
        sandbox: {},
        modules: [{ id: "foundation", status: "available", initial_failure_verified: false }],
      });

      process.chdir(root);
      await createCli().parseAsync([
        "node",
        "speclearn",
        "verify",
        "foundation",
        "--baseline",
      ]);

      expect(process.exitCode ?? 0).toBe(0);
      expect((await readProgress(root))?.modules[0]?.initial_failure_verified).toBe(true);
    } finally {
      process.chdir(previousDirectory);
      process.exitCode = previousExitCode;
      await rm(root, { recursive: true, force: true });
    }
  });
});
