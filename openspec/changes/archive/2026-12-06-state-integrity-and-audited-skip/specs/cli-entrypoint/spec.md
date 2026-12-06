# Spec Delta

## MODIFIED Requirements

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

#### Scenario: Regression command runs on feature test success
- **WHEN** the module declares a `regression_command` and feature tests pass
- **THEN** the CLI SHALL run the regression command and require exit code 0 before marking the module completed

## REMOVED Requirements

### Requirement: Lock-tests command
**Reason**: Initial test snapshots are recorded through `speclearn verify` so agent-driven progress changes use the authorized verification workflow.
**Migration**: Run `speclearn verify [module-id]`; it snapshots declared test files when needed and continues with verification.
