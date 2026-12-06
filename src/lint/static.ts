import { lstat, readFile, readdir, stat } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import matter from "gray-matter";
import { parse as parseYaml } from "yaml";
import { CourseSpecLoadError, formatCourseSpecIssues, loadSpec } from "../parser/load-spec.js";
import type { CourseModule, CourseSpec } from "../schema/course-spec.js";
import type { CourseLintResult, LintDiagnostic } from "./types.js";

function projectRelative(projectRoot: string, filePath: string): string {
  const path = relative(projectRoot, filePath);
  return path || ".";
}

function lineContaining(source: string, value: string): number | undefined {
  const line = source.split(/\r?\n/).findIndex((line) => line.includes(value));
  return line < 0 ? undefined : line + 1;
}

function diagnostic(
  severity: LintDiagnostic["severity"],
  rule: string,
  message: string,
  suggestion: string,
  details: Partial<LintDiagnostic> = {},
): LintDiagnostic {
  return { severity, rule, message, suggestion, ...details };
}

function isWithinRoot(projectRoot: string, targetPath: string): boolean {
  const path = relative(projectRoot, targetPath);
  return path !== "" && path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}

async function pathKind(targetPath: string): Promise<"file" | "directory" | "other" | "missing"> {
  try {
    const info = await stat(targetPath);
    if (info.isFile()) return "file";
    if (info.isDirectory()) return "directory";
    return "other";
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") return "missing";
    throw error;
  }
}

async function targetCanBeScaffolded(projectRoot: string, targetPath: string): Promise<boolean> {
  let current = dirname(targetPath);
  while (current === projectRoot || isWithinRoot(projectRoot, current)) {
    try {
      const info = await lstat(current);
      if (info.isSymbolicLink() || !info.isDirectory()) return false;
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    current = dirname(current);
  }
  return false;
}

export function commandPathArguments(command: string): string[] {
  const tokens = command.match(/"[^"]*"|'[^']*'|[^\s]+/g) ?? [];
  return tokens
    .map((token) => token.replace(/^["']|["']$/g, "").replace(/[;,]$/, ""))
    .filter(
      (token) =>
        !token.startsWith("-") &&
        !token.includes("://") &&
        (/(?:^|[\\/])tests?[\\/]/i.test(token) ||
          /\.(?:test|spec)\.[a-z0-9]+$/i.test(token) ||
          (/[\\/]/.test(token) && /\.(?:py|js|jsx|ts|tsx|mjs|cjs|go|rs)$/i.test(token))),
    );
}

function isTestSource(filename: string): boolean {
  return /(?:\.test\.|\.spec\.|(?:^|[\\/])test_[^\\/]+\.(?:py|rb)$|_test\.go$)/i.test(filename);
}

async function findTestFilesInDirectory(directory: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const files: string[] = [];
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await findTestFilesInDirectory(path)));
    else if (entry.isFile() && isTestSource(entry.name)) files.push(path);
  }
  return files;
}

function commandSyntaxError(command: string): string | undefined {
  if (!command.trim()) return "The command is empty.";
  if (/[\r\n]/.test(command) || command.includes(String.fromCharCode(0))) {
    return "The command must be a single line.";
  }

  let quote: "'" | '"' | null = null;
  let escaped = false;
  for (const character of command) {
    if (escaped) {
      escaped = false;
      continue;
    }
    if (character === "\\" && quote !== "'") {
      escaped = true;
      continue;
    }
    if (quote) {
      if (character === quote) quote = null;
    } else if (character === "'" || character === '"') {
      quote = character;
    }
  }
  if (quote) return "The command contains an unclosed quote.";
  if (/^[|&;]/.test(command.trim()) || /[|&;]\s*$/.test(command.trim())) {
    return "The command starts or ends with an incomplete shell operator.";
  }
  return undefined;
}

function referenceRootValue(source: string, filePath: string): unknown {
  return filePath.toLowerCase().endsWith(".md")
    ? matter(source).data
    : parseYaml(source);
}

async function collectTestFiles(
  projectRoot: string,
  testRoot: string,
  module: CourseModule,
  course: CourseSpec,
  source: string,
  courseFile: string,
  diagnostics: LintDiagnostic[],
): Promise<string[]> {
  const moduleDetails = { course: course.id, module: module.id };
  const found = new Set<string>();
  const declared = module.verification.test_files ?? [];

  for (const reference of declared) {
    let target = resolve(testRoot, reference);
    if (!isWithinRoot(testRoot, target)) {
      diagnostics.push(
        diagnostic(
          "error",
          "lint.reference.outside_project",
          `Declared test file "${reference}" resolves outside the project root.`,
          "Use a project-relative test path contained within the repository.",
          { ...moduleDetails, file: projectRelative(projectRoot, courseFile), line: lineContaining(source, reference) },
        ),
      );
      continue;
    }
    let kind = await pathKind(target);
    if (kind === "missing" && testRoot !== projectRoot) {
      const projectTarget = resolve(projectRoot, reference);
      if (isWithinRoot(projectRoot, projectTarget) && (await pathKind(projectTarget)) === "file") {
        target = projectTarget;
        kind = "file";
      }
    }
    if (kind === "file") {
      found.add(target);
      continue;
    }
    if (course.context_sources.reference_repo) {
      diagnostics.push(
        diagnostic(
          "warning",
          "lint.reference.remote_unavailable",
          `Cannot inspect test reference "${reference}" locally; the course points to a remote reference repository.`,
          "Check this path in the reference repository or add a local copy before sharing the course.",
          { ...moduleDetails, file: projectRelative(projectRoot, courseFile), line: lineContaining(source, reference) },
        ),
      );
      continue;
    }
    diagnostics.push(
      diagnostic(
        "error",
        "lint.reference.test_file_missing",
        `Declared test file "${reference}" does not exist in the project.`,
        "Create the test file or update test_files to point to an existing test.",
        { ...moduleDetails, file: projectRelative(projectRoot, courseFile), line: lineContaining(source, reference) },
      ),
    );
  }

  for (const reference of commandPathArguments(module.verification.test_command)) {
    if (declared.includes(reference)) continue;
    let target = resolve(testRoot, reference);
    if (!isWithinRoot(testRoot, target)) continue;
    let kind = await pathKind(target);
    if (kind === "missing" && testRoot !== projectRoot) {
      const projectTarget = resolve(projectRoot, reference);
      if (isWithinRoot(projectRoot, projectTarget)) {
        const projectKind = await pathKind(projectTarget);
        if (projectKind !== "missing") {
          target = projectTarget;
          kind = projectKind;
        }
      }
    }
    if (kind === "file" && isTestSource(target)) {
      found.add(target);
    } else if (kind === "directory") {
      for (const testFile of await findTestFilesInDirectory(target)) found.add(testFile);
    } else if (kind === "missing" && !course.context_sources.reference_repo) {
      diagnostics.push(
        diagnostic(
          "error",
          "lint.reference.command_path_missing",
          `Test command path "${reference}" does not exist in the project.`,
          "Correct the command path or add the referenced test source.",
          { ...moduleDetails, file: projectRelative(projectRoot, courseFile), line: lineContaining(source, reference) },
        ),
      );
    }
  }

  return [...found];
}

async function checkTestQuality(
  projectRoot: string,
  course: CourseSpec,
  module: CourseModule,
  testFiles: string[],
  diagnostics: LintDiagnostic[],
): Promise<void> {
  if (testFiles.length === 0) {
    diagnostics.push(
      diagnostic(
        "warning",
        "lint.test.sources_unavailable",
        `Could not identify test source files for module "${module.id}"; test quality was not inspected.`,
        "Declare verification.test_files or use a test_command with recognizable test paths.",
        { course: course.id, module: module.id },
      ),
    );
    return;
  }

  const assertionPattern =
    /\b(?:expect\s*\(|assert(?:\.[A-Za-z_$][\w$]*)?\s*\(|assert\s+|self\.assert[A-Z]\w*\s*\(|pytest\.raises\s*\(|should\.)|\.to(?:Be|Equal|Match|Throw|Have)\w*\s*\(/i;
  const placeholderPatterns = [
    /\btrue\s*===\s*true\b/i,
    /\bfalse\s*===\s*false\b/i,
    /\bexpect\s*\(\s*(true|false|\d+)\s*\)\s*\.\s*to(?:Be|Equal)\s*\(\s*\1\s*\)/i,
    /\bassert(?:\.equal|\.strictEqual)?\s*\(\s*(true|false|\d+)\s*,\s*\1\s*\)/i,
    /\bassert\s*\(\s*true\s*\)/i,
  ];

  for (const testFile of testFiles) {
    const source = await readFile(testFile, "utf8");
    const displayedPath = projectRelative(projectRoot, testFile);
    if (source.trim().length === 0) {
      diagnostics.push(
        diagnostic(
          "warning",
          "lint.test.empty_file",
          `Test file "${displayedPath}" for module "${module.id}" is empty.`,
          "Add assertions that exercise the module's business rules and edge cases.",
          { course: course.id, module: module.id, file: displayedPath },
        ),
      );
      continue;
    }

    const lines = source.split(/\r?\n/);
    for (const pattern of placeholderPatterns) {
      const lineIndex = lines.findIndex((line) => pattern.test(line));
      if (lineIndex >= 0) {
        diagnostics.push(
          diagnostic(
            "warning",
            "lint.test.placeholder_assertion",
            `Test file "${displayedPath}" contains an obvious placeholder assertion.`,
            "Replace constant comparisons with assertions about meaningful behavior and edge cases.",
            { course: course.id, module: module.id, file: displayedPath, line: lineIndex + 1 },
          ),
        );
        break;
      }
    }

    if (!assertionPattern.test(source)) {
      diagnostics.push(
        diagnostic(
          "warning",
          "lint.test.no_assertions",
          `Test file "${displayedPath}" for module "${module.id}" has no recognizable assertions.`,
          "Add assertions that check the expected behavior, including relevant edge cases.",
          { course: course.id, module: module.id, file: displayedPath },
        ),
      );
    }
  }
}

async function checkProjectReferences(
  projectRoot: string,
  course: CourseSpec,
  source: string,
  courseFile: string,
  diagnostics: LintDiagnostic[],
): Promise<void> {
  for (const module of course.modules) {
    const moduleDetails = { course: course.id, module: module.id };
    for (const reference of module.target_files ?? []) {
      const target = resolve(projectRoot, reference);
      if (!isWithinRoot(projectRoot, target)) {
        diagnostics.push(
          diagnostic(
            "error",
            "lint.reference.outside_project",
            `Target file "${reference}" resolves outside the project root.`,
            "Use a project-relative target_files path contained within the repository.",
            { ...moduleDetails, file: projectRelative(projectRoot, courseFile), line: lineContaining(source, reference) },
          ),
        );
        continue;
      }
      if ((await pathKind(target)) !== "missing") continue;
      if (course.context_sources.reference_repo) {
        diagnostics.push(
          diagnostic(
            "warning",
            "lint.reference.remote_unavailable",
            `Cannot inspect target reference "${reference}" locally; the course points to a remote reference repository.`,
            "Check this path in the reference repository or add a local copy before sharing the course.",
            { ...moduleDetails, file: projectRelative(projectRoot, courseFile), line: lineContaining(source, reference) },
          ),
        );
        continue;
      }
      const scaffoldable = await targetCanBeScaffolded(projectRoot, target);
      diagnostics.push(
        diagnostic(
          scaffoldable ? "warning" : "error",
          scaffoldable ? "lint.target.scaffoldable" : "lint.target.unsafe_path",
          scaffoldable
            ? `Target file "${reference}" is missing but can be scaffolded safely.`
            : `Target file "${reference}" is missing and its parent path cannot be created safely.`,
          scaffoldable
            ? "Create this target file when the learner starts the module."
            : "Choose a project-relative target path whose existing parent directories stay inside the project.",
          { ...moduleDetails, file: projectRelative(projectRoot, courseFile), line: lineContaining(source, reference) },
        ),
      );
    }
  }

  for (const reference of course.context_sources.mandatory_adrs) {
    const target = resolve(projectRoot, reference);
    if (!isWithinRoot(projectRoot, target)) {
      diagnostics.push(
        diagnostic(
          "error",
          "lint.reference.outside_project",
          `Mandatory ADR "${reference}" resolves outside the project root.`,
          "Use a project-relative ADR path contained within the repository.",
          { course: course.id, file: projectRelative(projectRoot, courseFile), line: lineContaining(source, reference) },
        ),
      );
      continue;
    }
    if ((await pathKind(target)) === "file") continue;
    if (course.context_sources.reference_repo) {
      diagnostics.push(
        diagnostic(
          "warning",
          "lint.reference.remote_unavailable",
          `Cannot inspect mandatory ADR "${reference}" locally; the course points to a remote reference repository.`,
          "Check this path in the reference repository or add a local copy before sharing the course.",
          { course: course.id, file: projectRelative(projectRoot, courseFile), line: lineContaining(source, reference) },
        ),
      );
    } else {
      diagnostics.push(
        diagnostic(
          "error",
          "lint.reference.adr_missing",
          `Mandatory ADR "${reference}" does not exist in the project.`,
          "Add the ADR or update mandatory_adrs to reference an existing file.",
          { course: course.id, file: projectRelative(projectRoot, courseFile), line: lineContaining(source, reference) },
        ),
      );
    }
  }
}

export async function lintCourseFile(
  projectRoot: string,
  courseFilePath: string,
  testRoot = projectRoot,
): Promise<CourseLintResult> {
  const courseFile = resolve(projectRoot, courseFilePath);
  const result: CourseLintResult = {
    courseFile: projectRelative(projectRoot, courseFile),
    diagnostics: [],
  };
  let source: string;
  try {
    source = await readFile(courseFile, "utf8");
  } catch (error) {
    result.diagnostics.push(
      diagnostic(
        "error",
        "lint.course.unreadable",
        `Unable to read course file: ${error instanceof Error ? error.message : String(error)}`,
        "Check that the path exists and is readable.",
        { file: result.courseFile },
      ),
    );
    return result;
  }

  let course: CourseSpec;
  try {
    course = await loadSpec(courseFile);
    result.courseId = course.id;
  } catch (error) {
    const issues =
      error instanceof CourseSpecLoadError
        ? formatCourseSpecIssues(error.issues)
        : [error instanceof Error ? error.message : String(error)];
    for (const issue of issues) {
      result.diagnostics.push(
        diagnostic(
          "error",
          "lint.course.invalid_spec",
          issue,
          "Fix the COURSE-SPEC structure and rerun `speclearn lint`.",
          { file: result.courseFile },
        ),
      );
    }
    return result;
  }

  let raw: unknown;
  try {
    raw = referenceRootValue(source, courseFile);
  } catch {
    raw = undefined;
  }
  if (typeof raw === "object" && raw !== null && !Array.isArray(raw) && !("mode" in raw)) {
    result.diagnostics.push(
      diagnostic(
        "warning",
        "lint.course.mode_defaulted",
        "The course omits mode, so COURSE-SPEC 1.0 uses its default: sandbox.",
        "Add `mode: sandbox` or `mode: workspace` to make the delivery mode explicit.",
        { course: course.id, file: result.courseFile },
      ),
    );
  }

  for (const [index, module] of course.modules.entries()) {
    for (const prerequisite of module.prerequisites) {
      const prerequisiteIndex = course.modules.findIndex((entry) => entry.id === prerequisite);
      if (prerequisiteIndex >= index) {
        result.diagnostics.push(
          diagnostic(
            "error",
            "lint.module.prerequisite_order",
            `Module "${module.id}" appears before prerequisite "${prerequisite}".`,
            "Move the prerequisite earlier in the modules list.",
            {
              course: course.id,
              module: module.id,
              file: result.courseFile,
              line: lineContaining(source, `id: ${module.id}`),
            },
          ),
        );
      }
    }
    if (module.universal_concepts.length === 0 || module.arch_context.length === 0) {
      result.diagnostics.push(
        diagnostic(
          "warning",
          "lint.module.objectives_unclear",
          `Module "${module.id}" needs both transferable concepts and project-specific context to explain its learning objectives.`,
          "Add meaningful universal_concepts and arch_context entries for this module.",
          { course: course.id, module: module.id, file: result.courseFile },
        ),
      );
    }
    if (module.verification.rubric_checks.length === 0) {
      result.diagnostics.push(
        diagnostic(
          "warning",
          "lint.module.acceptance_criteria_unclear",
          `Module "${module.id}" has no acceptance criteria in rubric_checks.`,
          "Add concrete checks for the module's business rules and edge cases.",
          { course: course.id, module: module.id, file: result.courseFile },
        ),
      );
    }
    const syntaxIssue = commandSyntaxError(module.verification.test_command);
    if (syntaxIssue) {
      result.diagnostics.push(
        diagnostic(
          "error",
          "lint.command.invalid_syntax",
          `Module "${module.id}" has an invalid test_command: ${syntaxIssue}`,
          "Use a single-line command with balanced quotes and complete shell operators.",
          { course: course.id, module: module.id, file: result.courseFile, line: lineContaining(source, "test_command:") },
        ),
      );
    }
  }

  await checkProjectReferences(projectRoot, course, source, courseFile, result.diagnostics);
  for (const module of course.modules) {
    const testFiles = await collectTestFiles(
      projectRoot,
      testRoot,
      module,
      course,
      source,
      courseFile,
      result.diagnostics,
    );
    await checkTestQuality(projectRoot, course, module, testFiles, result.diagnostics);
  }
  return result;
}

export async function discoverCourseFiles(specsRoot: string): Promise<string[]> {
  const supported = /\.(?:course\.)?md$|\.ya?ml$/i;
  const files: string[] = [];
  async function visit(directory: string): Promise<void> {
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
      throw error;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const path = join(directory, entry.name);
      if (entry.isDirectory()) await visit(path);
      else if (entry.isFile() && supported.test(entry.name)) files.push(path);
    }
  }
  await visit(specsRoot);
  return files.sort((left, right) => left.localeCompare(right));
}

export async function resolveCourseSelector(
  projectRoot: string,
  selector?: string,
): Promise<{ files: string[]; error?: string }> {
  const specsRoot = resolve(projectRoot, ".speclearn", "specs");
  if (selector === undefined) {
    const files = await discoverCourseFiles(specsRoot);
    return files.length > 0
      ? { files }
      : { files: [], error: `No COURSE-SPEC files found under ${projectRelative(projectRoot, specsRoot)}.` };
  }

  if (/\.(?:course\.)?md$|\.ya?ml$/i.test(selector)) {
    return { files: [resolve(projectRoot, selector)] };
  }

  const files = await discoverCourseFiles(specsRoot);
  const matches: string[] = [];
  for (const file of files) {
    const basename = file.slice(file.lastIndexOf(sep) + 1).replace(/\.(?:course\.)?md$|\.ya?ml$/i, "").replace(/\.course$/i, "");
    let courseId = basename;
    try {
      courseId = (await loadSpec(file)).id;
    } catch {
      // Filename matching still permits lint to report malformed course files.
    }
    if (courseId === selector || basename === selector) matches.push(file);
  }
  if (matches.length === 0) {
    return { files: [], error: `No course with ID "${selector}" was found under .speclearn/specs/.` };
  }
  if (matches.length > 1) {
    return {
      files: [],
      error: `Course ID "${selector}" is ambiguous: ${matches.map((file) => projectRelative(projectRoot, file)).join(", ")}.`,
    };
  }
  return { files: matches };
}
