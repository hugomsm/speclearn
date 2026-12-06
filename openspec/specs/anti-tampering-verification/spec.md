# anti-tampering-verification Specification

## Purpose
Anti-tampering verification ensures test files are locked and unchanged before local test success can unlock module completion and dependent DAG nodes.

## Requirements

### Requirement: Test file locking
SpecLearn SHALL compute and store hashes for a module's declared `verification.test_files` as part of the `speclearn verify` workflow, providing tamper-proof test verification without requiring a separate state-writing command.

#### Scenario: Verification starts without a test snapshot
- **WHEN** the learner runs `speclearn verify <module>` for a module whose test files have not been snapshotted
- **THEN** the verifier SHALL snapshot the declared test files as part of that command and SHALL proceed with verification using the snapshot

#### Scenario: Test files are snapshotted during verification
- **WHEN** the learner starts verification for a module whose test files have not been snapshotted
- **THEN** the verifier SHALL hash every declared test file and SHALL store the hashes in progress state as part of the verification workflow

#### Scenario: Test file is missing or empty
- **WHEN** a declared test file is missing or contains no assertion-bearing content
- **THEN** the CLI SHALL reject the snapshot and SHALL store no success hash for that file

### Requirement: Integrity validation before verification
The verifier SHALL compare current test-file hashes with their locked values before accepting test success, ensuring tamper-proof test verification.

#### Scenario: Test file is unchanged
- **WHEN** the file exists, is non-empty, and matches its locked hash
- **THEN** tamper-proof test verification SHALL pass

#### Scenario: Test file is deleted, emptied, or modified
- **WHEN** a declared test file differs from its locked hash or cannot be read
- **THEN** verification SHALL fail before module completion with a plain explanation that the test files appear to have changed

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

### Requirement: Initial test-failure evidence integrity
SpecLearn SHALL accept `initial_failure_verified` only when it was recorded by a successful Initial Failing Test Check and remains covered by the module's valid state checksum.

#### Scenario: Initial test-failure evidence is recorded
- **WHEN** `speclearn verify <module> --baseline` launches the module feature-test command and receives a non-zero test exit code
- **THEN** the CLI SHALL record `initial_failure_verified: true` and update that module's state checksum

#### Scenario: Initial test-failure evidence is changed outside the CLI
- **WHEN** a module's initial test-failure flag or other checksummed state is changed without a matching valid checksum
- **THEN** normal verification SHALL reject the evidence and SHALL require the learner to rerun the Initial Failing Test Check

#### Scenario: Completed module retains initial test-failure evidence
- **WHEN** a module started under the initial test-failure policy is completed after the Initial Failing Test Check
- **THEN** its checksum SHALL cover `initial_failure_verified: true` together with the other completed module integrity data

### Requirement: Deterministic verification signature
Successful verification SHALL generate a deterministic signature from course ID, module ID, test command, and exit code 0 before unlocking dependent modules.

#### Scenario: Signature is generated
- **WHEN** subprocess execution and tamper-proof test verification both succeed
- **THEN** the CLI SHALL generate the deterministic signature and SHALL persist completion evidence only from that result

#### Scenario: Progress state is edited directly
- **WHEN** `progress.json` is changed to add `completed` or a signature without a successful verification
- **THEN** the CLI SHALL reject the missing or invalid verification evidence and SHALL not unlock downstream modules

### Requirement: User-facing integrity messaging
CLI messages about test file integrity SHALL describe the user benefit rather than raw cryptographic implementation details.

#### Scenario: Integrity failure is reported
- **WHEN** tamper-proof test verification fails
- **THEN** the CLI SHALL report that the test files appear to have been changed and SHALL not expose SHA-256 hash values in the primary error message

#### Scenario: Hash details are available for diagnostics
- **WHEN** the user runs the CLI in verbose or error-diagnostic context
- **THEN** detailed hash information MAY be shown to assist in debugging
