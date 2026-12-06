# Design

## Context

See `proposal.md` for motivation and the delta specs for the observable contract. The existing loader already parses Markdown frontmatter and YAML into COURSE-SPEC 1.0, whose canonical fields differ from some terms in the request. The current initial-test verifier runs commands in the project root and may update progress, so lint must not call that state-changing workflow for `--check-tests`.

## Goals / Non-Goals

**Goals:**
- Reuse the current loader and COURSE-SPEC 1.0 contract while adding deterministic quality diagnostics.
- Keep ordinary linting static and safe to run in CI.
- Make live test checks explicitly opt-in and prevent them from mutating the original project or progress.
- Present diagnostics that point to a course, module, field, or source line when available.

**Non-Goals:**
- Introduce new COURSE-SPEC fields or alter the existing `validate` command.
- Claim that static heuristics can prove a test suite is meaningful.
- Run arbitrary test commands during default linting or update `.speclearn/state/`.
- Provide an operating-system security sandbox for user-authored test commands.

## Decisions

### Map requested concepts onto COURSE-SPEC 1.0

Use the existing `id`, `universal_concepts`, `arch_context`, `rubric_checks`, and `verification.test_command` fields for the corresponding course ID, learning-objective evidence, acceptance criteria, and module command. Preserve the schema's `mode: sandbox` default; lint warns when authors omit `mode` so strict CI can require an explicit choice without breaking existing valid files.

**Alternative considered:** Add the requested `course_id`, `learning_objectives`, `acceptance_criteria`, and `verify_command` keys. This would create a second contract or require a schema migration when existing fields already express the same data.

### Separate static parsing from command execution

Static lint reuses `loadSpec`, then applies semantic, path, command-string, and test-source heuristics. It checks module order against prerequisite order, validates explicit file references, and distinguishes missing implementation targets that can be scaffolded from missing test or ADR references. Command syntax checks are conservative and platform-neutral; they do not prove that the executable exists or that the command succeeds.

Test-quality checks examine declared `test_files` and test paths recognized in supported command forms. Empty files, no recognizable assertions, and obvious constant placeholder assertions are warnings, not claims about full semantic test quality. If test sources cannot be identified, report that limitation. Diagnostics include stable rule IDs and severity, module/field/file/line where available, a plain-language explanation, and a suggested fix.

**Alternative considered:** Run every test command during lint. This would make routine linting slow and execute user-authored commands unexpectedly, so execution is limited to the explicit `--check-tests` option.

### Make warnings non-blocking by default

Errors always produce a non-zero exit code. Warnings produce exit 0 unless `--strict` is supplied, in which case any warning produces a non-zero exit code. JSON output uses the same diagnostics and summary as human output but writes no banners, colors, or spinner text to stdout.

**Alternative considered:** Treat every heuristic warning as an error. Test-framework diversity and remote references make that too brittle for existing courses.

### Resolve files without changing course data

Resolve relative local references from the project root, not from the course file's directory. Check declared `test_files`, `target_files`, and mandatory local ADR paths. Missing `target_files` are reported as scaffoldable only when their parent location can be created safely; lint never creates files. When a remote `reference_repo` cannot be inspected locally, report the path check as unavailable instead of treating the remote path as missing.

**Alternative considered:** Resolve paths relative to the course file. COURSE-SPEC commands and project files are interpreted from the learner's repository root, so a course's location should not silently change their meaning.

### Use disposable copies for live initial-test checks

For each module, prepare a temporary copy with the required sources, tests, and runnable test environment; omit `.git/` and `.speclearn/state/`; then remove only that module's declared `target_files` from the copy before running only its `verification.test_command`. A launched non-zero exit confirms a failing baseline; exit 0, launch failure, missing/overlapping targets, or inability to prepare the copy is reported as unconfirmed. Always clean up the temporary copy and report cleanup failures. Never fall back to executing in the original workspace or call the state-writing `verifyInitialFailure` workflow.

The explicit flag limits surprising execution, and the temporary working copy protects project files and progress state. This is workspace isolation, not a hardened operating-system sandbox: a test command could still access external resources available to the invoking user.

**Alternative considered:** Run the existing baseline verifier. It runs in the original project and can write progress evidence, which is not appropriate for a lint dry-run.

### Run lint after proposal generation

Update the shared `/slx:propose` template so every adapter runs existing schema validation first, then `speclearn lint` against the exact generated path. The skill fixes errors, reruns lint after changes, and reports remaining warnings. It does not use `--check-tests` unless the learner explicitly requests that live run.

**Alternative considered:** Add adapter-specific instructions. Shared templates are the source used by the built-in adapters and prevent their propose workflows from drifting.

## Risks / Trade-offs

- [Static assertion patterns can miss valid assertions or flag unusual test styles] → Keep heuristic findings as warnings by default, include rule IDs and remediation, and document supported patterns.
- [A disposable copy may be large or lack a runnable dependency environment] → Run only on explicit request and report inconclusive setup failures without executing in the original workspace.
- [Test commands can access external resources even from a temporary working directory] → Do not run them by default; clearly describe `--check-tests` as executing course-declared commands.
- [Legacy courses may omit explicit mode or reference remote files] → Preserve schema defaults and report non-local or optional-field conditions as warnings rather than invalidating the course.

## Migration Plan

No course schema or progress-state migration is required. Add lint as a new CLI command and update generated `/slx:propose` instructions; existing `validate` behavior and COURSE-SPEC 1.0 files remain supported. Rollback can remove the lint command and proposal instruction without changing saved course files.
