# Spec Delta

## ADDED Requirements

### Requirement: COURSE-SPEC lint CLI command
The CLI SHALL expose `speclearn lint [path|course-id]` with optional strict, JSON, and live-test-check modes.

#### Scenario: Lint command help is requested
- **WHEN** the learner runs `speclearn lint --help`
- **THEN** the CLI SHALL describe the optional course path or ID and the `--strict`, `--json`, and `--check-tests` options

#### Scenario: Lint command is run
- **WHEN** the learner runs `speclearn lint` with a course selector or without one
- **THEN** the CLI SHALL lint the selected course or all course files under `.speclearn/specs/` when no selector is supplied

#### Scenario: Warnings are found
- **WHEN** lint finds warnings but no errors and `--strict` is not set
- **THEN** the command SHALL display the warnings and exit with code 0

#### Scenario: Errors or strict warnings are found
- **WHEN** lint finds errors or lint runs with `--strict` and finds any warning
- **THEN** the command SHALL display diagnostics and exit with a non-zero code

#### Scenario: Machine-readable output is requested
- **WHEN** the learner supplies `--json`
- **THEN** the CLI SHALL emit structured diagnostics without banners, spinners, or human-readable output mixed into the JSON

#### Scenario: Live test checks are requested
- **WHEN** the learner supplies `--check-tests`
- **THEN** the CLI SHALL run the isolated initial test checks defined by the course lint capability
- **AND** SHALL not run those declared test commands during ordinary static linting
