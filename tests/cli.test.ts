import { describe, expect, it } from "vitest";
import { BANNER, createCli, main, VERSION } from "../src/cli.js";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readProgress, writeProgress } from "../src/state/progress.js";
import { verifyModule } from "../src/commands/verify.js";

describe("speclearn CLI", () => {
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
    expect(commandNames).not.toContain("lock-tests");
    expect(program.commands.find((command) => command.name() === "validate")?.helpInformation()).toContain("<path>");
    expect(program.commands.find((command) => command.name() === "verify")?.helpInformation()).toContain("--all");
    expect(program.commands.find((command) => command.name() === "verify")?.helpInformation()).toContain("--baseline");
    expect(program.commands.find((command) => command.name() === "skip")?.helpInformation()).toContain("--reason <text>");
    expect(program.commands.find((command) => command.name() === "start")?.helpInformation()).toContain("--intro");
    expect(program.commands.find((command) => command.name() === "start")?.helpInformation()).toContain("--no-intro");
    expect(
      program.commands
        .find((command) => command.name() === "config")
        ?.commands.find((command) => command.name() === "set")
        ?.helpInformation(),
    ).toContain("new-course, first-time, or never");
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
