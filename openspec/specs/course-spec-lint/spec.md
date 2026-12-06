# course-spec-lint Specification

## Purpose

Course linting catches structural problems, missing project references, and weak test definitions before COURSE-SPEC files are shared or committed.

## Requirements

### Requirement: COURSE-SPEC lint command
The CLI SHALL lint one course by path or ID, or all local courses when no selector is supplied.

#### Scenario: A path or course ID is supplied
- **WHEN** the learner runs `speclearn lint <path|course-id>`
- **THEN** the CLI SHALL resolve the selected course and parse it through the COURSE-SPEC loader
- **AND** SHALL report actionable diagnostics for that course

#### Scenario: No selector is supplied
- **WHEN** the learner runs `speclearn lint` without a path or course ID
- **THEN** the CLI SHALL lint every supported COURSE-SPEC file under `.speclearn/specs/`
- **AND** SHALL report when that directory contains no course files

#### Scenario: A course ID is ambiguous or cannot be resolved
- **WHEN** a course ID matches multiple files or no course file
- **THEN** the CLI SHALL report the ambiguity or missing course and SHALL not lint an arbitrary file

### Requirement: Static structural and reference checks
The linter SHALL validate COURSE-SPEC 1.0 structure and report module-level structural, command, and project-reference issues.

#### Scenario: Course structure is inspected
- **WHEN** a course is linted
- **THEN** the linter SHALL validate the existing COURSE-SPEC 1.0 fields, including course `id` and `title`, ordered modules, per-module learning concepts and architecture context, `rubric_checks`, and `verification.test_command`
- **AND** SHALL treat these existing fields as the corresponding course ID, learning objectives, acceptance criteria, and verify command without requiring new schema fields
- **AND** SHALL warn when `mode` is omitted and explain that COURSE-SPEC 1.0 defaults it to `sandbox`

#### Scenario: Module order violates prerequisites
- **WHEN** a module appears before one of its declared prerequisites
- **THEN** the linter SHALL report an error identifying the module and prerequisite

#### Scenario: Referenced project paths are checked
- **WHEN** a course declares `test_files`, `target_files`, or local mandatory ADR paths
- **THEN** the linter SHALL report missing required test or ADR files as errors
- **AND** SHALL report a missing target file as scaffoldable only when its parent directory exists or can be created safely
- **AND** SHALL not create or modify any project files during static linting

#### Scenario: External project references cannot be checked locally
- **WHEN** a course refers to files in a remote `reference_repo` that is not available in the local workspace
- **THEN** the linter SHALL report the unverifiable paths as warnings rather than claiming they exist

#### Scenario: Verification command is malformed
- **WHEN** a module has an empty or syntactically malformed `verification.test_command`
- **THEN** the linter SHALL report an error identifying the module and command
- **AND** SHALL not execute the command during static linting

### Requirement: Static test-quality diagnostics
The linter SHALL identify suspicious test definitions with actionable warnings without claiming that static heuristics prove test quality.

#### Scenario: Declared test file is empty or has no recognizable assertion
- **WHEN** a discoverable module test file is empty or contains no recognizable assertion
- **THEN** the linter SHALL report a warning with the module and file location
- **AND** SHALL suggest adding assertions for the module's business rules and edge cases

#### Scenario: Test file contains an obvious placeholder assertion
- **WHEN** a discoverable test file contains a known trivial assertion such as `true === true`
- **THEN** the linter SHALL report a warning with the module and line location when available

#### Scenario: Test sources cannot be identified statically
- **WHEN** the linter cannot identify test files from `test_files` or supported test-command paths
- **THEN** it SHALL report that test quality could not be inspected rather than claiming the tests are strong

### Requirement: Lint diagnostics and exit behavior
The linter SHALL provide stable human-readable or JSON diagnostics and predictable exit codes for local use and CI.

#### Scenario: Course has no lint errors
- **WHEN** lint completes with no errors and warnings are absent or `--strict` is not set
- **THEN** the CLI SHALL exit with code 0

#### Scenario: Course has lint errors or strict warnings
- **WHEN** lint finds an error or `--strict` is set and lint finds any warning
- **THEN** the CLI SHALL exit with a non-zero code

#### Scenario: JSON output is requested
- **WHEN** the learner runs `speclearn lint [path|course-id] --json`
- **THEN** the CLI SHALL emit machine-readable diagnostics with course, module, file, line, severity, rule, message, and remediation details where available
- **AND** SHALL not mix human-oriented status text into the JSON output

### Requirement: Isolated initial test check
The `--check-tests` option SHALL verify module test commands in a disposable copy without modifying the original workspace or learner progress.

#### Scenario: A module declares test and implementation targets
- **WHEN** the learner runs lint with `--check-tests` and the module declares non-overlapping `test_files` and `target_files`
- **THEN** the CLI SHALL create a disposable project copy, omit that module's implementation targets, and run only its `verification.test_command` in the copy
- **AND** SHALL require a launched test command to exit non-zero to confirm the initial failing test check
- **AND** SHALL not run `regression_command` or write `.speclearn/state/`

#### Scenario: Tests pass before implementation or the command cannot launch
- **WHEN** a module's test command exits 0, cannot launch, or the initial state cannot be isolated
- **THEN** the CLI SHALL report the module as not confirmed and exit non-zero
- **AND** SHALL distinguish an already-passing suite from a launch or isolation error

#### Scenario: A module cannot be isolated
- **WHEN** `--check-tests` is requested but the module lacks usable implementation targets or its test files overlap those targets
- **THEN** the CLI SHALL report that the baseline could not be isolated
- **AND** SHALL not fall back to running the command in the original workspace
