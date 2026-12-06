# deterministic-module-verification Specification

## Purpose
Deterministic module verification executes the course-declared test command locally and exposes structured process results for the CLI and `/slx:verify` workflow.

## Requirements

### Requirement: Active module verification selection
The verification command SHALL resolve a requested course and module, inferring the course only when exactly one course has been started.

#### Scenario: Module ID is supplied
- **WHEN** the learner runs `speclearn verify <module-id> --course <course-id>`
- **THEN** the CLI SHALL verify that the module belongs to the selected COURSE-SPEC and execute that module's declared test command

#### Scenario: Module ID is omitted
- **WHEN** the learner runs `speclearn verify --course <course-id>` without a module ID
- **THEN** the CLI SHALL resolve the current active or available module within that course

#### Scenario: An explicit course is selected
- **WHEN** the learner omits the course ID and exactly one course has been started
- **THEN** the CLI SHALL use that course to resolve the requested or current module

#### Scenario: Multiple courses require selection
- **WHEN** the learner omits the course ID and multiple courses have been started
- **THEN** the CLI SHALL prompt for a course in an interactive terminal or list course IDs and require an explicit choice in non-interactive use

#### Scenario: Module does not belong to selected course
- **WHEN** the requested module ID is not in the selected COURSE-SPEC
- **THEN** verification SHALL report the mismatch and SHALL NOT use a same-named module from another course

### Requirement: Deterministic subprocess execution
The verifier SHALL execute the module's `verification.test_command` locally and return its exit code, standard output, and standard error.

#### Scenario: Test command starts
- **WHEN** verification starts for a valid module
- **THEN** the CLI SHALL run the declared command in the project working directory and SHALL capture process exit code, stdout, and stderr

#### Scenario: Test command cannot start
- **WHEN** the test command is missing or the process cannot be launched
- **THEN** the CLI SHALL report a verification failure with diagnostic output and SHALL not mark the module completed

#### Scenario: Regression command is executed
- **WHEN** a module defines a `regression_command` and test command execution succeeds
- **THEN** the verifier SHALL execute the declared regression command locally and capture its exit code, stdout, and stderr

### Requirement: Verification result reporting
The CLI SHALL report test success or failure in a stable, terminal-readable format using plain language that describes outcomes in terms of learning progress.

#### Scenario: Tests pass
- **WHEN** test execution returns exit code 0 and tamper-proof test verification passes
- **THEN** the CLI SHALL mark the module completed and SHALL display the updated learning path

#### Scenario: Tests fail
- **WHEN** test execution returns an exit code other than 0
- **THEN** the CLI SHALL report stdout and stderr, SHALL preserve module completion state, and SHALL not claim completion

#### Scenario: Regression command failure blocks completion
- **WHEN** regression command execution returns a non-zero exit code
- **THEN** the CLI SHALL report the regression failure stdout and stderr, SHALL preserve module completion state, and SHALL not advance the learning path

### Requirement: Course-wide verification audit
The verifier SHALL audit completed modules in the selected course by re-running their declared automated checks and validating their locked test-file hashes.

#### Scenario: All completed modules are audited
- **WHEN** the learner runs `speclearn verify --all --course <course-id>`
- **THEN** the CLI SHALL re-run each completed module's declared test command and any required regression command
- **AND** SHALL validate each module's locked test-file hashes before accepting the audit

#### Scenario: A completed module fails its audit
- **WHEN** an audited module's test command, regression command, or test-file integrity check fails
- **THEN** the CLI SHALL invalidate that module's completion in the selected course so it no longer satisfies prerequisites there
- **AND** SHALL report the failed module and reason without presenting it as completed

#### Scenario: A module is skipped
- **WHEN** `speclearn verify --all` encounters a module with a valid `skipped` state
- **THEN** the CLI SHALL not run tests for that module or change its skipped state
- **AND** SHALL identify it as skipped in the selected course, distinct from audited completion

#### Scenario: Audit reports course outcomes
- **WHEN** the course-wide audit finishes
- **THEN** the CLI SHALL report each audited module as completed or invalidated and each bypassed module as skipped
- **AND** SHALL return a non-zero process status if any completed module fails its audit

#### Scenario: Audit course is omitted
- **WHEN** the learner runs `speclearn verify --all` without a course ID
- **THEN** the CLI SHALL infer the only started course or request an explicit selection when multiple courses exist
- **AND** SHALL NOT audit other courses in the same invocation


### Requirement: Initial failing test check
The verifier SHALL confirm that a module's feature tests fail before implementation and SHALL require that evidence before recording completion.

#### Scenario: Module tests fail before implementation
- **WHEN** the learner runs `speclearn verify <module> --baseline` and the module's feature-test command launches and exits non-zero
- **THEN** the CLI SHALL record `initial_failure_verified: true` and report that module tests fail before implementation begins

#### Scenario: Module tests pass before implementation
- **WHEN** the feature-test command exits successfully during the Initial Failing Test Check before any implementation code is written
- **THEN** the CLI SHALL tell the learner to strengthen test assertions before starting
- **AND** SHALL NOT record `initial_failure_verified: true` or permit the learner to proceed to implementation

#### Scenario: Test command cannot launch
- **WHEN** the feature-test command cannot be launched
- **THEN** the CLI SHALL report the launch failure and SHALL NOT record valid initial test-failure evidence

#### Scenario: Normal verification has no initial test-failure evidence
- **WHEN** the learner runs `speclearn verify <module>` without valid `initial_failure_verified` evidence
- **THEN** the verifier SHALL refuse to mark the module completed and SHALL direct the learner to run `speclearn verify <module> --baseline`

#### Scenario: Workspace check avoids unrelated regressions
- **WHEN** a workspace module defines feature tests and a broader regression command
- **THEN** the Initial Failing Test Check SHALL run only the module's `verification.test_command` and SHALL NOT use the broader regression command

#### Scenario: Sandbox check tests the active module
- **WHEN** a module is started in sandbox mode
- **THEN** the Initial Failing Test Check SHALL run that module's declared feature-test command before implementation begins

#### Scenario: Existing completion predates the initial test-failure check
- **WHEN** a module was already completed before the Initial Failing Test Check was introduced and has no initial test-failure evidence
- **THEN** normal verification SHALL NOT invalidate that recorded completion solely because the evidence is absent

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

### Requirement: Course-specific verification workspace
Verification SHALL use the execution root and locked test files belonging to the selected course.

#### Scenario: A course has a workspace root
- **WHEN** a module is verified for a course using sandbox mode
- **THEN** the test and regression commands SHALL run from that course's `.speclearn/sandbox/<course-id>/` execution root
- **AND** test-file integrity checks SHALL use that course's declared test files

#### Scenario: An in-place course is verified
- **WHEN** a module is verified for a course using workspace or chaos mode
- **THEN** the test and regression commands SHALL run from the project workspace for that course only
