# Proposal

## Why

COURSE-SPEC loading currently checks schema validity, but course authors have no single command to catch missing project files, unclear module criteria, or empty and trivial tests before sharing a course. A deterministic lint command will surface those issues early and provide a CI-friendly check without changing the existing course format.

## What Changes

- Add `speclearn lint [path|course-id]` for static COURSE-SPEC, project-reference, command, and test-quality checks.
- Add `--strict` to make warnings fail and `--json` for structured CI output.
- Add opt-in `--check-tests` to run each module's initial failing test check in a disposable isolated project copy without changing learner progress or the original workspace.
- Update `/slx:propose` to run lint on the exact generated course file and resolve reported errors before declaring it ready.
- Keep COURSE-SPEC 1.0 compatible: map `id` to course ID, module concepts/context to learning objectives, `rubric_checks` to acceptance criteria, and `verification.test_command` to each module's verify command. Since `mode` defaults to `sandbox` in 1.0, an omitted mode is reported as a warning rather than making an existing valid course unusable.

## Capabilities

### New Capabilities
- `course-spec-lint`: Deterministic static and optional isolated live checks for course specifications, with actionable diagnostics and CI output.

### Modified Capabilities
- `cli-entrypoint`: Add the lint command and its flags, output, and exit-code behavior.
- `course-spec-format`: Define lint checks against the existing COURSE-SPEC 1.0 fields and references.
- `deterministic-module-verification`: Support lint's opt-in initial-failure checks without changing learner progress.
- `learning-sandbox-isolation`: Keep live lint checks inside a disposable project copy.
- `sdl-pedagogy-skills`: Require `/slx:propose` to lint generated course files.
- `agent-adapter-system`: Include the updated propose workflow in every generated adapter.

## Impact

Expected changes include a CLI lint command and diagnostics layer, focused parser/filesystem/test-runner tests, shared `/slx:propose` templates and adapter-generation tests, and README documentation. The command will reuse the existing COURSE-SPEC parser and schema; it will not add fields or break existing course files. Normal linting remains static; declared test commands run only when the learner explicitly passes `--check-tests`.
