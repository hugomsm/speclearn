# learning-progress-state Specification

## Purpose
Local progress state records active learning context and module DAG status while keeping volatile progress and scratchpad data outside source control.

## Requirements

### Requirement: Progress state model
The system SHALL store independent course progress under `courses.<course_id>` in `.speclearn/state/progress.json`, including each course's specification path, delivery mode, sandbox or worktree location, module states, test-file hashes, and completion timestamps, while preserving repository-level first-start history.

#### Scenario: Progress state is initialized
- **WHEN** a SpecLearn workspace is bootstrapped without an existing progress file
- **THEN** the state manager SHALL create a valid progress structure with an empty `courses` map and no global active-course pointer
- **AND** SHALL retain repository-level course-start history separately from individual course entries

#### Scenario: Course progress is recorded
- **WHEN** a course and module state are available
- **THEN** each course SHALL have its own entry under `courses.<course_id>` and each module SHALL have one of `locked`, `available`, `in_progress`, `invalidated`, `skipped`, or `completed`
- **AND** each module SHALL have a `state_checksum` derived from its course ID, module ID, status, state timestamp, and verified test hash when applicable
- **AND** a state change in one course SHALL NOT replace or alter another course's progress

#### Scenario: Session delivery mode override is recorded
- **WHEN** a course is started with an explicit delivery mode override or the learner switches modes for that course's session
- **THEN** the course entry SHALL record its effective `mode` and sandbox or worktree location
- **AND** the COURSE-SPEC file SHALL remain unmodified

#### Scenario: Legacy module state is loaded
- **WHEN** progress uses the previous single-course structure or contains a module without a valid `state_checksum`
- **THEN** the state manager SHALL expose the legacy course as its corresponding `courses.<course_id>` entry without losing other valid state
- **AND** SHALL treat a missing or mismatched module checksum as invalidated and unverified until the learner runs the course-scoped `speclearn verify` or `speclearn skip` command

#### Scenario: Legacy progress is migrated
- **WHEN** a state-changing CLI command writes progress after reading a valid legacy single-course file
- **THEN** the state manager SHALL atomically write the new `courses.<course_id>` structure
- **AND** SHALL preserve valid verification evidence while binding migrated checksums to the course ID
- **AND** SHALL NOT refresh or bless legacy entries whose checksums are missing or invalid

#### Scenario: Course is started for the first time
- **WHEN** a course is activated and has no prior course-start record
- **THEN** repository-level progress SHALL record that the course has started and whether its introduction is due
- **AND** SHALL identify it as the repository's first course when no earlier course-start record exists

#### Scenario: An active course is resumed
- **WHEN** a course has already been started in the repository
- **THEN** progress state SHALL preserve its course-start history so a resume is not treated as a new course
- **AND** SHALL resume only that course's modules and sandbox

#### Scenario: Learner switches courses
- **WHEN** a different course is activated
- **THEN** progress state SHALL retain every existing course entry and its course-start history
- **AND** SHALL add or resume the selected course without replacing another course's entry

#### Scenario: Legacy progress has no course-start history
- **WHEN** progress contains a legacy active course but no course-start history
- **THEN** the state manager SHALL infer that course as already started without inventing history for other courses

### Requirement: State read and write integrity
The state manager SHALL validate state reads and writes, reject untrusted module entries, and avoid overwriting unrelated user or course data.

#### Scenario: State file is malformed
- **WHEN** `progress.json` cannot be parsed or violates the state schema
- **THEN** the state manager SHALL report a clear integrity error and SHALL not silently replace the file

#### Scenario: Module checksum matches
- **WHEN** a module entry has a valid `state_checksum`
- **THEN** the state manager SHALL trust only the data covered by that checksum

#### Scenario: Module checksum is missing or mismatched
- **WHEN** `status`, `start`, `verify`, or `skip` reads a module entry with a missing or mismatched checksum
- **THEN** the state manager SHALL treat that module as invalidated and unverified
- **AND** SHALL NOT trust it as completed or as satisfying prerequisites
- **AND** SHALL prompt the learner to run `speclearn verify <module>` or `speclearn skip <module>`
- **AND** SHALL NOT refresh or bless the invalid entry's checksum merely by reading it

#### Scenario: State is updated
- **WHEN** a valid state change is requested
- **THEN** the state manager SHALL serialize the complete state atomically, regenerate checksums for authorized module state changes, and preserve fields not changed by the operation

### Requirement: Status display
The `speclearn status` command SHALL render a visual progress bar and a DAG-oriented module tree for a selected course.

#### Scenario: Active course has module progress
- **WHEN** the learner runs `speclearn status <course-id>` for a course with module progress
- **THEN** the CLI SHALL display that course, a progress percentage or completed-module bar, and each module in dependency-aware terminal output
- **AND** SHALL distinguish `completed`, `skipped`, and `invalidated` modules

#### Scenario: Invalidated state is displayed
- **WHEN** one or more module checksums in a course are missing or mismatched
- **THEN** status SHALL identify those modules as invalidated and tell the learner to verify or explicitly skip them for that course

#### Scenario: Course selection is needed
- **WHEN** the learner runs `speclearn status` and more than one course is stored
- **THEN** the CLI SHALL prompt for a course in an interactive terminal or list available course IDs and require an explicit choice in non-interactive use

#### Scenario: No active course exists
- **WHEN** progress state contains no course entries
- **THEN** the CLI SHALL report that initialization or course activation is required instead of showing an empty course as active

### Requirement: Sandbox and mastery state transitions

Progress state SHALL record sandbox activation and explicit learner-requested skips independently for each course without allowing testless completion.

#### Scenario: Sandbox is activated
- **WHEN** `speclearn start <course>` creates or selects an isolated workspace
- **THEN** progress state SHALL store the course's specification path, sandbox branch or path, and prerequisite-valid module states under `courses.<course_id>`

#### Scenario: Module is intentionally skipped
- **WHEN** `speclearn skip <module> --course <course-id>` is accepted
- **THEN** progress state SHALL set that course's module to `skipped`, record `skipped_at`, preserve the optional reason, and store a valid course-bound `state_checksum`
- **AND** the skipped module SHALL remain distinct from `completed`

#### Scenario: A skip unlocks eligible modules
- **WHEN** a module has a valid skipped or completed state in its own course
- **THEN** the module SHALL satisfy prerequisites for eligible downstream modules in that course
- **AND** an invalidated or unverified entry SHALL NOT satisfy prerequisites

#### Scenario: Module remains incomplete
- **WHEN** no successful deterministic verification exists
- **THEN** the module SHALL remain non-completed even if skip status is used

### Requirement: Course-scoped module integrity
The state manager SHALL validate module checksums within their owning course so integrity failures remain isolated to the affected course.

#### Scenario: One course contains a tampered module
- **WHEN** `status`, `start`, `verify`, or `skip` reads a course with a missing or mismatched module checksum
- **THEN** the state manager SHALL invalidate that module in that course and SHALL NOT trust it as completed or as satisfying prerequisites
- **AND** SHALL leave checksummed module entries in other courses unchanged

#### Scenario: A module entry is moved between course records
- **WHEN** a module entry with a checksum for one course ID is placed under a different course ID
- **THEN** the state manager SHALL detect the course-binding mismatch and treat that module as invalidated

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
