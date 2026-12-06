# Spec Delta

## ADDED Requirements

### Requirement: Disposable lint test workspace
Live lint checks SHALL run in a temporary project copy and leave the learner's workspace and progress state unchanged.

#### Scenario: An isolated baseline is prepared
- **WHEN** `speclearn lint --check-tests` prepares a module test run
- **THEN** it SHALL create a disposable copy containing the required project sources, test files, and runnable test environment
- **AND** SHALL omit `.git/` and `.speclearn/state/`
- **AND** SHALL remove only that module's declared implementation targets from the copy before running its test command

#### Scenario: The isolated copy cannot be prepared
- **WHEN** required files or the test environment cannot be copied or made available in the temporary workspace
- **THEN** lint SHALL report the check as inconclusive
- **AND** SHALL not run the test command in the learner's original workspace

#### Scenario: A live lint check finishes
- **WHEN** an isolated test command completes or fails to launch
- **THEN** lint SHALL remove its temporary workspace
- **AND** SHALL report cleanup failures instead of silently claiming the check completed cleanly
