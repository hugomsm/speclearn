# Spec Delta

## MODIFIED Requirements

### Requirement: Test file locking
SpecLearn SHALL compute and store hashes for a module's declared `verification.test_files` as part of the `speclearn verify` workflow, providing tamper-proof test verification without requiring a separate state-writing command.

#### Scenario: Verification starts without a test snapshot
- **WHEN** the learner runs `speclearn verify <module>` for a module whose test files have not been snapshotted
- **THEN** the verifier SHALL snapshot the declared test files as part of that command and SHALL proceed with verification using the snapshot

#### Scenario: Lock tests command is run
- **WHEN** the learner starts verification for a module whose test files have not been snapshotted
- **THEN** the verifier SHALL hash every declared test file and SHALL store the hashes in progress state as part of the verification workflow

#### Scenario: Test file is missing or empty
- **WHEN** a declared test file is missing or contains no assertion-bearing content
- **THEN** the CLI SHALL reject the snapshot and SHALL store no success hash for that file

## ADDED Requirements

### Requirement: Progress state checksum validation
SpecLearn SHALL detect module progress entries that were changed without an authorized state transition by validating a deterministic checksum on each entry.

#### Scenario: Module state is altered
- **WHEN** a module's ID, status, state timestamp, or applicable verified test hash no longer matches its `state_checksum`
- **THEN** `status`, `start`, and `verify` SHALL treat the module as invalidated and unverified
- **AND** SHALL not trust its completion or allow it to satisfy prerequisites
- **AND** SHALL direct the learner to `speclearn verify <module>` or `speclearn skip <module>`

#### Scenario: Legacy state has no checksum
- **WHEN** progress contains a module entry from an older format without `state_checksum`
- **THEN** SpecLearn SHALL load the entry without replacing the file, report it as invalidated and unverified, and require verification or an explicit skip before trusting it

#### Scenario: Authorized state transition restores integrity
- **WHEN** the learner successfully verifies or explicitly skips an invalidated module
- **THEN** SpecLearn SHALL write a new checksum for that authorized state and SHALL not restore any other module's unverified completion
