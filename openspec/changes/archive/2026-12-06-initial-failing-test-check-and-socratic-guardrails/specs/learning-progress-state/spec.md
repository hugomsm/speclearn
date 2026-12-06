# Spec Delta

## ADDED Requirements

### Requirement: Initial test-failure evidence in module progress
Progress state SHALL record whether a module's feature tests failed before implementation and SHALL bind that evidence to completed module integrity.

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
- **AND** the module SHALL remain blocked from implementation until its assertions are strengthened and the check is rerun

#### Scenario: Test command cannot start
- **WHEN** the feature-test command cannot be launched
- **THEN** progress state SHALL NOT record `initial_failure_verified: true` and the CLI SHALL report the launch failure

#### Scenario: Module completion includes initial test-failure evidence
- **WHEN** a module started under the initial test-failure policy is marked completed after successful verification
- **THEN** its `initial_failure_verified` value SHALL be true and SHALL be included in its `state_checksum`

#### Scenario: Existing completion is grandfathered
- **WHEN** progress contains a module already marked completed before the Initial Failing Test Check was introduced and without initial test-failure evidence
- **THEN** the initial test-failure policy SHALL NOT invalidate that completion or claim that the tests failed before implementation
