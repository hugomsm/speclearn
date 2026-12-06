# cli-entrypoint Specification

## Purpose

The CLI entrypoint establishes a reliable executable interface for SpecLearn on supported Node.js runtimes and provides discoverable basic help information.

## Requirements

### Requirement: ESM executable package

The package SHALL expose an executable named `speclearn` that resolves to `dist/cli.js` and SHALL support Node.js 24 or newer.

#### Scenario: Installed executable starts

- **WHEN** a caller invokes `speclearn` after package installation
- **THEN** Node.js SHALL execute the built ESM entrypoint
- **AND** the entrypoint SHALL have a valid Node.js shebang

### Requirement: CLI identity and help

The CLI SHALL display the SpecLearn ASCII banner and package version, and SHALL provide Commander-based help output.

#### Scenario: User requests help

- **WHEN** the user invokes `speclearn --help`
- **THEN** the CLI SHALL print available command information and usage without executing unrelated application behavior

#### Scenario: User starts the CLI

- **WHEN** the user invokes `speclearn` without arguments
- **THEN** the CLI SHALL present the banner and an actionable help-oriented status

### Requirement: CLI smoke coverage

The foundation SHALL include an automated smoke test for the CLI entrypoint.

#### Scenario: Smoke test runs

- **WHEN** the test suite executes
- **THEN** the CLI smoke test SHALL validate that the entrypoint can be loaded or invoked and SHALL verify a stable basic output contract

### Requirement: Course validation command

The CLI SHALL provide a `validate` command that loads and validates a COURSE-SPEC file and reports readable success or failure information.

#### Scenario: Valid course is validated

- **WHEN** the user runs `speclearn validate <path>` for a valid `.course.md`, `.md`, `.course.yaml`, or `.yml` course
- **THEN** the CLI SHALL report successful validation and exit with a successful status

#### Scenario: Invalid course is rejected

- **WHEN** the course file is missing, unreadable, has malformed frontmatter or YAML, or fails COURSE-SPEC validation
- **THEN** the CLI SHALL format the relevant path and error details for terminal users and exit with a non-zero status

#### Scenario: Cyclic course graph is rejected

- **WHEN** the course modules contain a prerequisite cycle
- **THEN** the validation command SHALL identify the DAG integrity failure instead of reporting only a generic parse error

### Requirement: Init command

The CLI SHALL expose `init` as an interactive or explicit non-interactive workspace bootstrap command.

#### Scenario: Init is requested

- **WHEN** the user runs `speclearn init` or `speclearn init --agents <agents> --yes`
- **THEN** the CLI SHALL create or update the SpecLearn workspace and selected adapter integrations

#### Scenario: Init is interrupted

- **WHEN** prompting or workspace writes fail
- **THEN** the CLI SHALL report the failure and SHALL not claim initialization succeeded

### Requirement: Status command
The CLI SHALL expose `status` to read and render local learning progress.

#### Scenario: Status is requested
- **WHEN** the user runs `speclearn status`
- **THEN** the CLI SHALL render the local progress state and return successfully
- **AND** SHALL distinguish completed, skipped, and invalidated modules

#### Scenario: Progress state is unavailable or invalid
- **WHEN** the progress file is missing, malformed, or contains a module with a missing or mismatched state checksum
- **THEN** the CLI SHALL explain whether initialization is required or state integrity is invalid
- **AND** SHALL tell the learner to re-verify or explicitly skip an invalidated module

### Requirement: Start course command
The CLI SHALL provide `speclearn start <course>` with optional `--sandbox`, `--workspace`, `--intro`, and `--no-intro` flags to activate course progress, establish the effective delivery mode, and resolve the course introduction decision.

#### Scenario: Course starts safely

- **WHEN** the user starts a valid course
- **THEN** the CLI SHALL validate the course, inspect Git status, initialize progress, and record the sandbox location or branch

#### Scenario: Course cannot start safely

- **WHEN** Git has unrelated changes and no safe isolation choice is accepted
- **THEN** the CLI SHALL not modify the production workspace or active progress

#### Scenario: Delivery mode override is provided
- **WHEN** the user runs `speclearn start <course> --workspace` or `speclearn start <course> --sandbox`
- **THEN** the CLI SHALL record the specified delivery mode in progress state as the session override
- **AND** SHALL not mutate the source COURSE-SPEC file

#### Scenario: Course introduction decision is reported
- **WHEN** `speclearn start <course>` completes course activation
- **THEN** its result SHALL clearly indicate whether `/slx:start` should show the briefing
- **AND** the decision SHALL use the saved preference, course history, and any one-time override

#### Scenario: Course introduction is overridden
- **WHEN** the learner runs `speclearn start <course> --intro` or `--no-intro`
- **THEN** the CLI SHALL show or suppress the introduction for that invocation regardless of the saved preference
- **AND** SHALL not change the saved preference

#### Scenario: Conflicting course introduction overrides are supplied
- **WHEN** the learner supplies both `--intro` and `--no-intro`
- **THEN** the CLI SHALL reject the command with a clear error

### Requirement: Course introduction configuration command
The CLI SHALL let learners set the course introduction preference to `new-course`, `first-time`, or `never`.

#### Scenario: A valid preference is set
- **WHEN** the learner runs `speclearn config set course_intro <mode>` with a supported mode
- **THEN** the CLI SHALL save the preference in `.speclearn/config.json` and confirm the selected mode

#### Scenario: An unsupported preference is set
- **WHEN** the learner supplies a value other than `new-course`, `first-time`, or `never`
- **THEN** the CLI SHALL report the supported values and SHALL leave configuration unchanged

#### Scenario: New-course preference is resolved
- **WHEN** the saved preference is `new-course`
- **THEN** `speclearn start <course>` SHALL request an introduction for a course not previously started and skip it for a resumed course

#### Scenario: First-time preference is resolved
- **WHEN** the saved preference is `first-time`
- **THEN** `speclearn start <course>` SHALL request an introduction only for the repository's first course start

#### Scenario: Never preference is resolved
- **WHEN** the saved preference is `never`
- **THEN** `speclearn start <course>` SHALL skip the introduction

### Requirement: Skip mastered module command
The CLI SHALL provide `speclearn skip <module> [--reason <text>]` to record an explicit, audited module bypass without marking it completed.

#### Scenario: Mastery skip is accepted
- **WHEN** the learner explicitly requests `speclearn skip <module>` with an optional reason
- **THEN** the CLI SHALL record the module as `skipped`, set `skipped_at`, preserve the optional reason, and store a valid state checksum
- **AND** SHALL report that skipped is distinct from verified or completed

#### Scenario: Mastery evidence is absent
- **WHEN** the learner explicitly requests a bypass without claiming demonstrated mastery
- **THEN** the CLI SHALL record the module as `skipped` rather than completed and SHALL not require test evidence

#### Scenario: Skipped module unlocks downstream work
- **WHEN** a module has a valid skipped state
- **THEN** the CLI SHALL update prerequisite-aware availability for eligible downstream modules

### Requirement: Verify command
The CLI SHALL expose `verify [module-id]` for deterministic module verification and `verify --all` for auditing completed modules in the active course.

#### Scenario: Verify command runs
- **WHEN** the user runs `speclearn verify [module-id]`
- **THEN** the CLI SHALL execute the module test command and integrity checks and SHALL set a non-zero process status on failure

#### Scenario: Course-wide audit runs
- **WHEN** the user runs `speclearn verify --all`
- **THEN** the CLI SHALL re-run automated checks and validate locked test hashes for all completed modules in the active course
- **AND** SHALL clearly distinguish completed audit results from skipped modules
- **AND** SHALL set a non-zero process status if an audited module fails and is invalidated

#### Scenario: Initial Failing Test Check is requested
- **WHEN** the user runs `speclearn verify <module-id> --baseline`
- **THEN** the CLI SHALL run the module's feature-test command and report whether it failed before implementation
- **AND** SHALL not mark the module completed from this check
- **AND** SHALL exit successfully when a launched test command confirms the initial failure

#### Scenario: Tests already pass or the command cannot run
- **WHEN** tests pass before implementation during the Initial Failing Test Check, or the feature-test command cannot be launched
- **THEN** the CLI SHALL report the specific outcome
- **AND** for passing tests SHALL tell the learner to strengthen test assertions before starting
- **AND** SHALL not record valid initial test-failure evidence and SHALL set a non-zero process status

#### Scenario: Regression command runs on feature test success
- **WHEN** the module declares a `regression_command` and feature tests pass
- **THEN** the CLI SHALL run the regression command and require exit code 0 before marking the module completed

### Requirement: CLI command descriptions

Every CLI subcommand SHALL provide a clear, concise description that uses plain, benefit-first language accessible to junior-to-mid developers.

#### Scenario: Command descriptions are displayed

- **WHEN** the user runs `speclearn --help` or `speclearn <command> --help`
- **THEN** every command description SHALL use plain language that describes what the command does for the user, avoiding unnecessary academic or infrastructure-heavy jargon

#### Scenario: Spinner and progress messages
- **WHEN** the CLI runs an operation with a spinner or progress indicator
- **THEN** status messages SHALL be written in plain, conversational language (e.g., "Setting up skills and guardrails..." rather than "Bootstrapping agent skills and guardrails...")

### Requirement: Recap configuration command
The CLI SHALL let learners configure automatic recap generation and whether notes are tracked by Git.

#### Scenario: Automatic recap setting is changed
- **WHEN** the learner runs `speclearn config set auto_recap true` or `false`
- **THEN** the CLI SHALL save the selected value in `.speclearn/config.json` and confirm the setting

#### Scenario: Note tracking setting is changed
- **WHEN** the learner runs `speclearn config set track_notes true` or `false`
- **THEN** the CLI SHALL save the selected value in `.speclearn/config.json`
- **AND** SHALL synchronize the managed `.speclearn/notes/` Git ignore entry with the selected value
- **AND** SHALL confirm the setting

#### Scenario: An unsupported recap setting value is supplied
- **WHEN** the learner supplies a value other than `true` or `false`
- **THEN** the CLI SHALL report the accepted values and SHALL leave configuration unchanged

### Requirement: Course notes command
The CLI SHALL provide `speclearn notes [course-id]` to display saved Markdown notes without modifying them.

#### Scenario: Notes are requested for the active course
- **WHEN** the learner runs `speclearn notes` and an active course is available
- **THEN** the CLI SHALL print that course's notes as clean Markdown

#### Scenario: Notes are requested for a specified course
- **WHEN** the learner runs `speclearn notes <course-id>`
- **THEN** the CLI SHALL print the specified course's notes as clean Markdown

#### Scenario: Notes or active course are unavailable
- **WHEN** the selected course has no notes, or no active course exists and no course ID was supplied
- **THEN** the CLI SHALL report the issue and provide the expected notes path or instructions to specify a course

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
