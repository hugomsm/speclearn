# Spec Delta

## MODIFIED Requirements

### Requirement: Progress state model
The system SHALL persist active course, sandbox location, session delivery mode override, module states, test-file hashes, completion timestamps, and a deterministic `state_checksum` for every module entry.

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
- **THEN** the state manager SHALL treat that module as invalidated and unverified, SHALL NOT trust it as completed or as satisfying prerequisites, and SHALL prompt the learner to run `speclearn verify <module>` or `speclearn skip <module>`
- **AND** the state manager SHALL NOT refresh or bless the invalid entry's checksum merely by reading it

#### Scenario: State is updated
- **WHEN** a valid state change is requested
- **THEN** the state manager SHALL serialize the complete state atomically, regenerate checksums for authorized module state changes, and SHALL preserve fields not changed by the operation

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

- **WHEN** the learner explicitly requests `speclearn skip <module> [--reason <text>]`
- **THEN** progress state SHALL set that module to `skipped`, record `skipped_at`, preserve the optional reason, and store a valid `state_checksum`
- **AND** the skipped module SHALL remain distinct from `completed`

#### Scenario: Module is skipped as mastered

- **WHEN** the learner explicitly requests a skip after demonstrating mastery
- **THEN** progress state SHALL record `skipped` rather than `skipped_mastered` or `completed`
- **AND** SHALL unlock eligible downstream modules only while the checksum remains valid

#### Scenario: A skip unlocks eligible modules

- **WHEN** a module has a valid `skipped` state or a valid `completed` state
- **THEN** the module SHALL satisfy prerequisites for eligible downstream modules
- **AND** an invalidated or unverified entry SHALL NOT satisfy prerequisites

#### Scenario: Module remains incomplete

- **WHEN** no successful deterministic verification exists
- **THEN** the module SHALL remain non-completed even if skip status is used

### Requirement: Verification evidence in progress state

Progress state SHALL store locked test hashes and a deterministic verification signature alongside successful module completion.

#### Scenario: Verification evidence is persisted

- **WHEN** a module passes test execution and integrity validation
- **THEN** progress state SHALL store test hashes, verification signature, completion timestamp, completed module status, and a valid `state_checksum`

#### Scenario: Verification evidence is missing or invalid

- **WHEN** completion is requested without a matching deterministic signature or valid state checksum
- **THEN** progress state SHALL remain incomplete and eligible downstream modules SHALL remain locked
