# Spec Delta

## ADDED Requirements

### Requirement: Initial failing test check
The verifier SHALL confirm that a module's feature tests fail before implementation and SHALL require that evidence before recording completion.

#### Scenario: Module tests fail before implementation
- **WHEN** the learner runs `speclearn verify <module> --baseline` and the module's feature-test command launches and exits non-zero
- **THEN** the CLI SHALL record `initial_failure_verified: true` and report, “Confirmed module tests fail before implementation begins”

#### Scenario: Module tests pass before implementation
- **WHEN** the feature-test command exits zero during the Initial Failing Test Check before any implementation code is written
- **THEN** the CLI SHALL report, “Test suite already passes with no code written—strengthen test assertions before starting”
- **AND** SHALL NOT record `initial_failure_verified: true` or permit the learner to proceed to implementation

#### Scenario: Test command cannot launch
- **WHEN** the feature-test command cannot be launched
- **THEN** the CLI SHALL report the launch failure and SHALL NOT record valid initial test-failure evidence

#### Scenario: Normal verification has no initial test-failure evidence
- **WHEN** the learner runs `speclearn verify <module>` without valid `initial_failure_verified` evidence
- **THEN** the verifier SHALL refuse to mark the module completed and SHALL direct the learner to run `speclearn verify <module> --baseline` to perform the Initial Failing Test Check

#### Scenario: Workspace check avoids unrelated regressions
- **WHEN** a workspace module defines feature tests and a broader regression command
- **THEN** the Initial Failing Test Check SHALL run only the module's `verification.test_command` and SHALL NOT use the broader regression command to confirm an initial test failure

#### Scenario: Sandbox check tests the active module
- **WHEN** a module is started in sandbox mode
- **THEN** the Initial Failing Test Check SHALL run that module's declared feature-test command before implementation begins

#### Scenario: Existing completion predates the initial test-failure check
- **WHEN** a module was already completed before the Initial Failing Test Check was introduced and has no initial test-failure evidence
- **THEN** normal verification SHALL NOT invalidate that recorded completion solely because the evidence is absent
