# learning-progress-state Specification

## Purpose
Local progress state records active learning context and module DAG status while keeping volatile progress and scratchpad data outside source control.

## Requirements

### Requirement: Progress state model
The system SHALL persist active course, sandbox location, session delivery mode override, course-start history, module states, test-file hashes, completion timestamps, and a deterministic `state_checksum` for every module entry in `.speclearn/state/progress.json`.

#### Scenario: Progress state is initialized
- **WHEN** a SpecLearn workspace is bootstrapped without an existing progress file
- **THEN** the state manager SHALL create a valid progress structure with no active course or modules

#### Scenario: Course progress is recorded
- **WHEN** a course and module state are available
- **THEN** each module SHALL have one of `locked`, `available`, `in_progress`, `invalidated`, `skipped`, or `completed`, an optional sandbox path or branch, test-file hashes, applicable completion or skip timestamps, and a `state_checksum`
- **AND** the checksum SHALL be derived deterministically from the module ID, status, state timestamp, and verified test hash when applicable

#### Scenario: Session delivery mode override is recorded
- **WHEN** a course is started with an explicit delivery mode override or the student switches modes for their session
- **THEN** progress state SHALL record the effective `mode` in `.speclearn/state/progress.json`
- **AND** the active COURSE-SPEC file SHALL remain unmodified

#### Scenario: Legacy module state is loaded
- **WHEN** progress contains a module entry without a `state_checksum`, including an entry using the legacy `skipped_mastered` status
- **THEN** the entry SHALL remain readable but SHALL be treated as invalidated and unverified until the learner runs `speclearn verify <module>` or `speclearn skip <module>`

#### Scenario: Course is started for the first time
- **WHEN** a course is activated and has no prior course-start record
- **THEN** progress state SHALL record that the course has started and whether its introduction is due
- **AND** SHALL identify it as the repository's first course when no earlier course-start record exists

#### Scenario: An active course is resumed
- **WHEN** a course has already been started in the repository
- **THEN** progress state SHALL preserve its course-start history so a resume is not treated as a new course

#### Scenario: Learner switches courses
- **WHEN** a different course is activated
- **THEN** progress state SHALL retain course-start history for previously active courses while storing the new active course and its introduction decision

#### Scenario: Legacy progress has no course-start history
- **WHEN** progress contains an active course but no course-start history
- **THEN** the state manager SHALL infer that active course as already started without inventing history for other courses

### Requirement: State read and write integrity
The state manager SHALL validate state reads and writes, reject untrusted module entries, and avoid overwriting unrelated user or course data.

#### Scenario: State file is malformed
- **WHEN** `progress.json` cannot be parsed or violates the state schema
- **THEN** the state manager SHALL report a clear integrity error and SHALL not silently replace the file

#### Scenario: Module checksum matches
- **WHEN** a module entry has a valid `state_checksum`
- **THEN** the state manager SHALL trust only the data covered by that checksum

#### Scenario: Module checksum is missing or mismatched
- **WHEN** `status`, `start`, or `verify` reads a module entry with a missing or mismatched checksum
- **THEN** the state manager SHALL treat that module as invalidated and unverified
- **AND** SHALL NOT trust it as completed or as satisfying prerequisites
- **AND** SHALL prompt the learner to run `speclearn verify <module>` or `speclearn skip <module>`
- **AND** SHALL NOT refresh or bless the invalid entry's checksum merely by reading it

#### Scenario: State is updated
- **WHEN** a valid state change is requested
- **THEN** the state manager SHALL serialize the complete state atomically, regenerate checksums for authorized module state changes, and preserve fields not changed by the operation

### Requirement: Status display
The `speclearn status` command SHALL render a visual progress bar and a DAG-oriented module tree.

#### Scenario: Active course has module progress
- **WHEN** the user runs `speclearn status`
- **THEN** the CLI SHALL display the active course, a progress percentage or completed-module bar, and each module in dependency-aware terminal output
- **AND** SHALL distinguish `completed`, `skipped`, and `invalidated` modules

#### Scenario: Invalidated state is displayed
- **WHEN** one or more module checksums are missing or mismatched
- **THEN** status SHALL identify those modules as invalidated and tell the learner to verify or explicitly skip them

#### Scenario: No active course exists
- **WHEN** progress state contains no active course
- **THEN** the CLI SHALL report that initialization or course activation is required instead of showing an empty course as active

### Requirement: Sandbox and mastery state transitions

Progress state SHALL record sandbox activation and explicit learner-requested skips without allowing testless completion.

#### Scenario: Sandbox is activated

- **WHEN** `speclearn start <course>` creates or selects an isolated workspace
- **THEN** progress state SHALL store the active course, sandbox branch or path, and prerequisite-valid module states

#### Scenario: Module is intentionally skipped
- **WHEN** `speclearn skip <module>` is accepted
- **THEN** progress state SHALL set that module to `skipped`, record `skipped_at`, preserve the optional reason, and store a valid `state_checksum`
- **AND** the skipped module SHALL remain distinct from `completed`

#### Scenario: A skip unlocks eligible modules
- **WHEN** a module has a valid `skipped` state or a valid `completed` state
- **THEN** the module SHALL satisfy prerequisites for eligible downstream modules
- **AND** an invalidated or unverified entry SHALL NOT satisfy prerequisites

#### Scenario: Module remains incomplete
- **WHEN** no successful deterministic verification exists
- **THEN** the module SHALL remain non-completed even if skip status is used

### Requirement: Verification evidence in progress state

Progress state SHALL store locked test hashes and a deterministic verification signature alongside successful module completion and its state checksum.

#### Scenario: Verification evidence is persisted

- **WHEN** a module passes test execution and integrity validation
- **THEN** progress state SHALL store test hashes, verification signature, completion timestamp, completed module status, and a valid `state_checksum`

#### Scenario: Verification evidence is missing or invalid
- **WHEN** completion is requested without a matching deterministic signature
- **THEN** progress state SHALL remain incomplete and eligible downstream modules SHALL remain locked

### Requirement: Initial test-failure evidence in module progress
Progress state SHALL record whether a module's feature tests failed before implementation and bind that evidence to completed module integrity.

#### Scenario: Newly started module awaits the initial check
- **WHEN** a module is initialized under the Initial Failing Test Check policy
- **THEN** progress state SHALL record `initial_failure_verified: false` until a valid check succeeds

#### Scenario: Module tests fail before implementation
- **WHEN** `speclearn verify <module> --baseline` launches the module's feature-test command and it exits non-zero
- **THEN** progress state SHALL record `initial_failure_verified: true` for that module
- **AND** the learner MAY begin implementation

#### Scenario: Module tests pass before implementation
- **WHEN** the feature-test command exits successfully during the initial check
- **THEN** progress state SHALL NOT record a valid initial test failure
- **AND** the module SHALL remain blocked until its assertions are strengthened and the check is rerun

#### Scenario: Test command cannot start
- **WHEN** the feature-test command cannot be launched
- **THEN** progress state SHALL NOT record `initial_failure_verified: true` and the CLI SHALL report the launch failure

#### Scenario: Module completion includes initial test-failure evidence
- **WHEN** a module started under the initial test-failure policy is marked completed after successful verification
- **THEN** its `initial_failure_verified` value SHALL be true and SHALL be included in its `state_checksum`

#### Scenario: Existing completion is grandfathered
- **WHEN** progress contains a module already marked completed before the Initial Failing Test Check was introduced and without initial test-failure evidence
- **THEN** the initial test-failure policy SHALL NOT invalidate that completion or claim that the tests failed before implementation
