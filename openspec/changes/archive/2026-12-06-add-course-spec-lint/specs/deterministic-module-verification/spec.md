# Spec Delta

## ADDED Requirements

### Requirement: Lint initial test check does not change learner progress
Lint's optional initial test check SHALL run module feature tests in an isolated copy without using the state-changing verification workflow.

#### Scenario: A module test command fails in the isolated copy
- **WHEN** `speclearn lint --check-tests` launches a module's `verification.test_command` after omitting its declared implementation targets and the command exits non-zero
- **THEN** lint SHALL report that the module's initial failing test check is confirmed
- **AND** SHALL not write progress state or claim that the module has been completed

#### Scenario: A module test command passes or cannot launch
- **WHEN** the module's test command exits 0 or cannot be launched during lint
- **THEN** lint SHALL report the baseline as unconfirmed and exit non-zero
- **AND** SHALL distinguish an already-passing suite from a command launch failure

#### Scenario: A broader regression command is declared
- **WHEN** a module declares both `test_command` and `regression_command`
- **THEN** the lint baseline check SHALL run only `test_command`
- **AND** SHALL not run `regression_command`
