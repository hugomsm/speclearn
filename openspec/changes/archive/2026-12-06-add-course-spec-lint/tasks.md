# Tasks

## 1. Static COURSE-SPEC Linting

- [x] 1.1 Implement static lint diagnostics using the existing COURSE-SPEC loader; verify tests cover COURSE-SPEC 1.0 field mapping, prerequisite order, command syntax, local references, scaffoldable targets, and remote-reference warnings.
- [x] 1.2 Add test-quality heuristics for empty files, missing recognizable assertions, and obvious placeholder assertions; verify `tests/lint.test.ts` covers each warning with module/file/line context where available.
- [x] 1.3 Document lint rules, COURSE-SPEC 1.0 field mapping, warning limitations, and path resolution in `README.md`; verify documentation matches the implemented diagnostics.

## 2. CLI and CI Output

- [x] 2.1 Register `speclearn lint [path|course-id]`, no-argument local-course discovery, `--strict`, and `--json`; verify CLI tests cover selector resolution, ambiguity, no courses found, exit codes, and clean JSON output.
- [x] 2.2 Document the lint command and CI usage in `README.md`; verify the documented flags, JSON contract, and warning exit behavior match the CLI.

## 3. Isolated Live Test Checks

- [x] 3.1 Implement `--check-tests` using a disposable project copy that excludes Git metadata and progress state and removes only the selected module's implementation targets; verify tests confirm no original workspace or progress changes and cleanup errors are reported.
- [x] 3.2 Verify each module's isolated command outcome distinguishes a confirmed failing baseline, an already-passing suite, launch failure, and isolation failure; tests must confirm only `verification.test_command` runs and `regression_command` is never run.
- [x] 3.3 Document that `--check-tests` executes course-declared commands only on explicit request and is workspace isolation, not an operating-system security sandbox; verify documentation reflects the command behavior.

## 4. Propose Skill and Adapter Guidance

- [x] 4.1 Update the shared `/slx:propose` template to run lint on the exact generated course after schema validation, repair errors, rerun lint, report remaining warnings, and avoid `--check-tests` unless requested; verify template tests cover these steps.
- [x] 4.2 Verify generated Claude Code, GitHub Copilot, Cursor, Antigravity, and Generic Agent outputs all include the same lint guidance; add or update adapter tests for every supported output.

## 5. Integration Validation

- [x] 5.1 Run the full test suite, type check, lint, and strict OpenSpec validation for `add-course-spec-lint`; verify all commands pass and every required planning artifact is complete.
