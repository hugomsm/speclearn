# Spec Delta

## MODIFIED Requirements

### Requirement: Verify command
The CLI SHALL expose `verify [module-id]` for deterministic module verification and `verify <module-id> --baseline` to perform the Initial Failing Test Check before implementation.

#### Scenario: Verify command runs
- **WHEN** the user runs `speclearn verify [module-id]`
- **THEN** the CLI SHALL execute the module test command and integrity checks, require valid `initial_failure_verified` evidence before completion, and SHALL set a non-zero process status on failure

#### Scenario: Regression command runs on feature test success
- **WHEN** the module declares a `regression_command` and feature tests pass
- **THEN** the CLI SHALL run the regression command and require exit code 0 before marking the module completed

#### Scenario: Initial Failing Test Check is requested
- **WHEN** the user runs `speclearn verify <module-id> --baseline`
- **THEN** the CLI SHALL run the module's feature-test command and report whether it failed before implementation
- **AND** SHALL not mark the module completed from this check
- **AND** SHALL exit successfully when a launched test command confirms the initial failure

#### Scenario: Tests already pass or the command cannot run
- **WHEN** tests pass before implementation during the Initial Failing Test Check, or the feature-test command cannot be launched
- **THEN** the CLI SHALL report the specific outcome; for passing tests it SHALL say, “Test suite already passes with no code written—strengthen test assertions before starting”
- **AND** SHALL not record valid `initial_failure_verified` evidence and SHALL set a non-zero process status
