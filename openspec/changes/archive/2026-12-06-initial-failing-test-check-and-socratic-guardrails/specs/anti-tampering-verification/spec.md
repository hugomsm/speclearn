# Spec Delta

## ADDED Requirements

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
