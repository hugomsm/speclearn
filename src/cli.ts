import { Command } from "commander";
import * as clack from "@clack/prompts";
import pc from "picocolors";
import { fileURLToPath } from "node:url";
import { setBooleanPreference, setCourseIntro } from "./config.js";
import {
  CourseSpecLoadError,
  formatCourseSpecIssues,
  loadSpec,
} from "./parser/load-spec.js";
import {
  initializeWorkspace,
  parseAgentIds,
  detectWorkspaceAgents,
  syncNotesGitIgnore,
} from "./init/initialize.js";
import { readCourseNotes } from "./notes.js";
import {
  lintCourseFile,
  resolveCourseSelector,
} from "./lint/static.js";
import { checkInitialFailures } from "./lint/live.js";
import type { LintDiagnostic } from "./lint/types.js";
import {
  createEmptyProgress,
  readProgress,
  renderDagStatus,
  renderProgressBar,
} from "./state/progress.js";
import { startCourse, type StartOptions } from "./sandbox/start.js";
import { skipModule } from "./sandbox/skip.js";
import { verifyAllModules, verifyInitialFailure, verifyModule } from "./commands/verify.js";

export const VERSION = "0.1.0";

export const BANNER = `
  S P E C L E A R N
  Spec-Driven Learning
  for Coding Agents`;

export function createCli(): Command {
  const program = new Command();

  program
    .name("speclearn")
    .description("Spec-Driven Learning (SDL) for Coding Agents")
    .version(VERSION, "-v, --version", "display the CLI version")
    .helpOption("-h, --help", "display help for command");

  program
    .command("validate")
    .description("Validate a COURSE-SPEC Markdown or YAML file")
    .argument("<path>", "path to a .course.md, .md, .course.yaml, or .yml file")
    .action(async (path: string) => {
      try {
        const course = await loadSpec(path);
        clack.outro(
          pc.green(`Valid COURSE-SPEC: ${course.id} (${course.modules.length} modules)`),
        );
      } catch (error) {
        if (error instanceof CourseSpecLoadError && error.kind === "validation") {
          const issues = formatCourseSpecIssues(error.issues);
          clack.log.error(pc.red("COURSE-SPEC validation failed"));
          for (const issue of issues) {
            clack.log.message(pc.yellow(issue));
          }
        } else {
          clack.log.error(
            pc.red(error instanceof Error ? error.message : String(error)),
          );
        }
        process.exitCode = 1;
      }
    });

  program
    .command("init")
    .description("Initialize SpecLearn in the current project")
    .option("--agents <agents>", "comma-separated agents: claude,copilot,antigravity,cursor,generic")
    .option("--yes", "accept the selected agents without prompting")
    .action(async (options: { agents?: string; yes?: boolean }) => {
      try {
        const isInteractive = Boolean(process.stdin.isTTY && !options.yes);
        if (isInteractive) {
          clack.intro(pc.bold("SpecLearn Initialization"));
        }

        let agentIds: string[];
        if (options.agents) {
          agentIds = parseAgentIds(options.agents);
          if (isInteractive) {
            const confirm = await clack.confirm({
              message: `Initialize adapters: ${agentIds.join(", ")}?`,
              initialValue: true,
            });
            if (clack.isCancel(confirm) || !confirm) {
              clack.cancel("Initialization cancelled");
              return;
            }
          }
        } else if (isInteractive) {
          const detected = await detectWorkspaceAgents(process.cwd());
          const selected = await clack.multiselect({
            message: "Select coding agents (Space to toggle, Enter to confirm)",
            options: [
              { value: "claude", label: "Claude Code", hint: ".claude/commands/slx/" },
              { value: "copilot", label: "GitHub Copilot", hint: ".github/prompts/" },
              { value: "antigravity", label: "Antigravity", hint: ".gemini/commands/ & ANTIGRAVITY.md" },
              { value: "cursor", label: "Cursor", hint: ".cursor/rules/speclearn.mdc" },
              { value: "generic", label: "Generic Agent", hint: ".agents/skills/ & AGENTS.md" },
            ],
            initialValues: detected,
            required: false,
          });
          if (clack.isCancel(selected)) {
            clack.cancel("Initialization cancelled");
            return;
          }
          agentIds = selected as string[];
        } else {
          agentIds = [];
        }

        const spinner = isInteractive ? clack.spinner() : null;
        if (spinner) {
          spinner.start("Setting up skills and guardrails...");
        }

        await initializeWorkspace({ projectRoot: process.cwd(), agents: agentIds });
        await createEmptyProgress(process.cwd());

        if (spinner) {
          spinner.stop(
            agentIds.length > 0
              ? `Set up ${agentIds.join(", ")} skills and guardrails`
              : "SpecLearn workspace initialized (no agent adapters selected)",
          );
        }

        clack.outro(pc.green("SpecLearn workspace initialized"));
      } catch (error) {
        clack.log.error(pc.red(error instanceof Error ? error.message : String(error)));
        process.exitCode = 1;
      }
    });

  program
    .command("config")
    .description("Manage SpecLearn preferences")
    .command("set")
    .description("Set a SpecLearn preference")
    .argument("<setting>", "preference to set (course_intro, auto_recap, track_notes)")
    .argument("<value>", "course_intro mode (new-course, first-time, never) or true/false")
    .action(async (setting: string, value: string) => {
      try {
        if (setting === "auto_recap" || setting === "track_notes") {
          const enabled = await setBooleanPreference(process.cwd(), setting, value);
          if (setting === "track_notes") {
            await syncNotesGitIgnore(process.cwd(), enabled);
          }
          clack.outro(pc.green(`Set ${setting} to ${enabled}`));
          return;
        }
        if (setting !== "course_intro") {
          throw new Error("Unsupported setting. Supported settings: course_intro, auto_recap, track_notes.");
        }
        const mode = await setCourseIntro(process.cwd(), value);
        clack.outro(pc.green(`Set course_intro to ${mode}`));
      } catch (error) {
        clack.log.error(pc.red(error instanceof Error ? error.message : String(error)));
        process.exitCode = 1;
      }
    });

  program
    .command("notes")
    .description("Display saved learning notes for a course")
    .argument("[course-id]", "course ID; defaults to the active course")
    .action(async (courseId?: string) => {
      try {
        const result = await readCourseNotes(process.cwd(), courseId);
        console.log(result.notes);
      } catch (error) {
        clack.log.error(pc.red(error instanceof Error ? error.message : String(error)));
        process.exitCode = 1;
      }
    });

  program
    .command("lint")
    .description("Check COURSE-SPEC files for structural and test-quality issues")
    .argument("[path-or-course-id]", "course file path or ID; defaults to all local courses")
    .option("--strict", "treat warnings as failures")
    .option("--json", "emit machine-readable JSON")
    .option("--check-tests", "run module test commands in disposable project copies")
    .action(async (
      selector: string | undefined,
      options: { strict?: boolean; json?: boolean; checkTests?: boolean },
    ) => {
      try {
        const selection = await resolveCourseSelector(process.cwd(), selector);
        const results = await Promise.all(
          selection.files.map((file) => lintCourseFile(process.cwd(), file)),
        );
        if (options.checkTests && !selection.error) {
          for (const result of results) {
            if (!result.courseId) continue;
            const live = await checkInitialFailures(process.cwd(), result.courseFile);
            result.baselineChecks = live.checks;
            result.diagnostics.push(...live.diagnostics);
          }
        }
        const diagnostics: LintDiagnostic[] = selection.error
          ? [{
              severity: "error",
              rule: "lint.selector.invalid",
              message: selection.error,
              suggestion: "Provide one course path or ID that resolves to exactly one local course.",
            }]
          : results.flatMap((result) => result.diagnostics);
        const errors = diagnostics.filter((entry) => entry.severity === "error").length;
        const warnings = diagnostics.filter((entry) => entry.severity === "warning").length;
        const exitCode = errors > 0 || (options.strict === true && warnings > 0) ? 1 : 0;

        if (options.json) {
          console.log(JSON.stringify({
            courses: results,
            diagnostics,
            summary: { courses: results.length, errors, warnings },
            exitCode,
          }));
        } else {
          for (const result of results) {
            clack.log.message(
              `Linting ${result.courseFile}${result.courseId ? ` (${result.courseId})` : ""}`,
            );
            for (const check of result.baselineChecks ?? []) {
              const label = check.status === "confirmed" ? pc.green(check.status) : pc.red(check.status);
              clack.log.message(
                `${label} ${check.module}: ${check.message}`,
              );
            }
          }
          for (const entry of diagnostics) {
            const location = [
              entry.module ? `module ${entry.module}` : undefined,
              entry.file,
              entry.line !== undefined ? `line ${entry.line}` : undefined,
            ]
              .filter(Boolean)
              .join(":");
            const label = entry.severity === "error" ? pc.red("error") : pc.yellow("warning");
            clack.log.message(
              `${label} ${entry.rule}${location ? ` [${location}]` : ""}: ${entry.message}\n  Fix: ${entry.suggestion}`,
            );
          }
          clack.outro(
            exitCode === 0
              ? pc.green(`Lint complete: ${results.length} course(s), ${warnings} warning(s)`)
              : pc.red(`Lint failed: ${errors} error(s), ${warnings} warning(s)`),
          );
        }

        process.exitCode = exitCode;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (options.json) {
          const diagnostic = {
            severity: "error",
            rule: "lint.internal_error",
            message,
            suggestion: "Fix the reported filesystem or linter error and rerun lint.",
          };
          console.log(JSON.stringify({
            courses: [],
            diagnostics: [diagnostic],
            summary: { courses: 0, errors: 1, warnings: 0 },
            exitCode: 1,
          }));
        } else {
          clack.log.error(pc.red(message));
        }
        process.exitCode = 1;
      }
    });

  program
    .command("start")
    .description("Start a COURSE-SPEC in sandbox or workspace mode")
    .argument("<course>", "path to a COURSE-SPEC Markdown or YAML file")
    .option("--workspace", "run in workspace mode — guide edits in real project files (overrides course setting)")
    .option("--sandbox", "run in sandbox mode — isolated branch or directory (overrides course setting)")
    .option("--intro", "show the course introduction for this start")
    .option("--no-intro", "skip the course introduction for this start")
    .action(async (coursePath: string, options: {
      workspace?: boolean;
      sandbox?: boolean;
      intro?: boolean;
    }) => {
      try {
        const modeOverride: "sandbox" | "workspace" | undefined =
          options.workspace ? "workspace" : options.sandbox ? "sandbox" : undefined;
        const startOptions: StartOptions = {
          ...(modeOverride ? { mode: modeOverride } : {}),
          ...(options.intro !== undefined ? { intro: options.intro } : {}),
        };
        const result = await startCourse(process.cwd(), coursePath, startOptions);
        const modeLabel = result.mode === "workspace" ? "workspace mode" : "sandbox";
        const location = result.mode === "workspace"
          ? "workspace (real project files)"
          : result.sandbox.branch
            ? `branch ${result.sandbox.branch}`
            : `directory ${result.sandbox.path ?? ".speclearn/sandbox/"}`;
        clack.outro(
          pc.green(
            `Started ${result.courseId} in ${location} [${modeLabel}]\nCourse introduction: ${result.showCourseIntro ? "show" : "skip"}`,
          ),
        );
      } catch (error) {
        clack.log.error(pc.red(error instanceof Error ? error.message : String(error)));
        process.exitCode = 1;
      }
    });

  program
    .command("skip")
    .description("Skip a module without marking it verified or completed")
    .argument("<module>", "module ID to mark as skipped")
    .option("--reason <text>", "record why you are skipping this module")
    .action(async (moduleId: string, options: { reason?: string }) => {
      try {
        await skipModule(process.cwd(), moduleId, options.reason);
        clack.outro(pc.green(`Marked ${moduleId} as skipped, not verified or completed`));
      } catch (error) {
        clack.log.error(pc.red(error instanceof Error ? error.message : String(error)));
        process.exitCode = 1;
      }
    });

  program
    .command("status")
    .description("Show your current learning progress")
    .action(async () => {
      try {
        const state = await readProgress(process.cwd());
        if (!state) {
          clack.log.warning("No learning progress found. Run speclearn init first.");
          return;
        }
        console.log(renderProgressBar(state));
        console.log(renderDagStatus(state));
      } catch (error) {
        clack.log.error(pc.red(error instanceof Error ? error.message : String(error)));
        process.exitCode = 1;
      }
    });

  program
    .command("verify")
    .description("Run your tests or audit all completed modules")
    .argument("[module-id]", "module ID; defaults to the active module")
    .option("--all", "re-run tests and integrity checks for completed modules in the active course")
    .option("--baseline", "confirm module tests fail before implementation begins")
    .action(async (moduleId: string | undefined, options: { all?: boolean; baseline?: boolean }) => {
      try {
        if (options.all && options.baseline) {
          throw new Error("Choose either --all or --baseline, not both.");
        }
        if (options.baseline) {
          if (!moduleId) {
            throw new Error("Provide a module ID for the Initial Failing Test Check.");
          }
          const result = await verifyInitialFailure(process.cwd(), moduleId);
          if (result.outcome === "confirmed") {
            clack.outro(pc.green(result.message));
          } else {
            clack.log.error(pc.red(result.message));
            for (const error of result.integrityErrors) {
              clack.log.message(pc.yellow(error));
            }
            if (result.stdout) console.log(result.stdout);
            if (result.stderr) console.log(result.stderr);
            process.exitCode = result.exitCode;
          }
          return;
        }
        if (options.all && moduleId) {
          throw new Error("Do not provide a module ID with --all.");
        }
        if (options.all) {
          const result = await verifyAllModules(process.cwd());
          for (const module of result.modules) {
            if (module.status === "completed") {
              clack.log.success(`${module.moduleId}: completed and audit passed`);
            } else if (module.status === "skipped") {
              clack.log.message(`${module.moduleId}: skipped (not audited)`);
            } else {
              clack.log.error(
                `${module.moduleId}: invalidated${module.reason ? ` — ${module.reason}` : ""}`,
              );
            }
          }
          clack.outro(
            result.exitCode === 0
              ? pc.green(`Course audit complete: ${result.courseId}`)
              : pc.red(`Course audit failed: ${result.courseId}`),
          );
          if (result.exitCode !== 0) process.exitCode = result.exitCode;
          return;
        }

        const result = await verifyModule(process.cwd(), moduleId);
        if (result.preconditionError) {
          clack.log.error(pc.red(result.preconditionError));
          process.exitCode = 1;
          return;
        }
        if (result.integrityErrors.length > 0) {
          clack.log.error(pc.red("Test files have changed — verification stopped"));
          for (const error of result.integrityErrors) {
            clack.log.message(pc.yellow(error));
          }
          process.exitCode = 1;
          return;
        }
        if (!result.completed) {
          clack.log.error(pc.red("Module verification failed"));
          if (result.stdout) console.log(result.stdout);
          if (result.stderr) console.log(result.stderr);
          process.exitCode = result.exitCode === -1 ? 1 : result.exitCode || 1;
          return;
        }
        clack.outro(pc.green(`Verified and completed ${result.moduleId}`));
        console.log(renderDagStatus(await readProgress(process.cwd()) ?? { active_course_id: result.courseId, sandbox: {}, modules: [] }));
      } catch (error) {
        clack.log.error(pc.red(error instanceof Error ? error.message : String(error)));
        process.exitCode = 1;
      }
    });

  return program;
}

export function renderBanner(): void {
  clack.intro(pc.bold("SpecLearn"));
  console.log(BANNER);
  console.log(pc.dim(`Version ${VERSION}`));
}

export async function main(argv: string[] = process.argv): Promise<void> {
  const startIndex = argv.indexOf("start");
  if (
    startIndex >= 0 &&
    argv.slice(startIndex + 1).includes("--intro") &&
    argv.slice(startIndex + 1).includes("--no-intro")
  ) {
    clack.log.error(pc.red("Choose either --intro or --no-intro, not both."));
    process.exitCode = 1;
    return;
  }

  const program = createCli();

  if (argv.length <= 2) {
    renderBanner();
    program.outputHelp();
    return;
  }

  await program.parseAsync(argv);
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectExecution) {
  await main();
}
