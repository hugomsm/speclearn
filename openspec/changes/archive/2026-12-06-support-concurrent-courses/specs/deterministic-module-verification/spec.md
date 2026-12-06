# Spec Delta

## MODIFIED Requirements

### Requirement: Active module verification selection
The verification command SHALL resolve a requested course and module, inferring the course only when exactly one course has been started.

#### Scenario: Module ID is supplied
- **WHEN** the learner runs `speclearn verify <module-id> --course <course-id>`
- **THEN** the CLI SHALL verify that the module belongs to the selected COURSE-SPEC and execute that module's declared test command

#### Scenario: Module ID is omitted
- **WHEN** the learner runs `speclearn verify --course <course-id>` without a module ID
- **THEN** the CLI SHALL resolve the current active or available module within that course

#### Scenario: A single course can be inferred
- **WHEN** the learner omits the course ID and exactly one course has been started
- **THEN** the CLI SHALL use that course to resolve the requested or current module

#### Scenario: Multiple courses require selection
- **WHEN** the learner omits the course ID and multiple courses have been started
- **THEN** the CLI SHALL prompt for a course in an interactive terminal or list course IDs and require an explicit choice in non-interactive use

#### Scenario: Module does not belong to selected course
- **WHEN** the requested module ID is not in the selected COURSE-SPEC
- **THEN** verification SHALL report the mismatch and SHALL NOT use a same-named module from another course

### Requirement: Course-wide verification audit
The verifier SHALL audit completed modules only within one selected course by re-running their declared automated checks and validating their locked test-file hashes.

#### Scenario: All completed modules are audited
- **WHEN** the learner runs `speclearn verify --all --course <course-id>`
- **THEN** the CLI SHALL re-run each completed module's declared test command and any required regression command in that course
- **AND** SHALL validate each module's locked test-file hashes before accepting the audit

#### Scenario: A completed module fails its audit
- **WHEN** an audited module's test command, regression command, or test-file integrity check fails
- **THEN** the CLI SHALL invalidate that module's completion in the selected course so it no longer satisfies prerequisites there
- **AND** SHALL report the failed module and reason without presenting it as completed

#### Scenario: A module is skipped
- **WHEN** `speclearn verify --all` encounters a module with a valid `skipped` state in the selected course
- **THEN** the CLI SHALL not run tests for that module or change its skipped state
- **AND** SHALL identify it as skipped, distinct from audited completion

#### Scenario: Audit reports course outcomes
- **WHEN** the course-wide audit finishes
- **THEN** the CLI SHALL identify the selected course and report each audited module as completed or invalidated and each bypassed module as skipped
- **AND** SHALL return a non-zero process status if any completed module in that course fails its audit

#### Scenario: Audit course is omitted
- **WHEN** the learner runs `speclearn verify --all` without a course ID
- **THEN** the CLI SHALL infer the only started course or request a selection when multiple courses exist
- **AND** SHALL NOT audit other courses in the same invocation

## ADDED Requirements

### Requirement: Course-specific verification workspace
Verification SHALL use the execution root and locked test files belonging to the selected course.

#### Scenario: Sandbox course is verified
- **WHEN** a module is verified for a course using sandbox mode
- **THEN** the test and regression commands SHALL run from that course's `.speclearn/sandbox/<course-id>/` execution root
- **AND** test-file integrity checks SHALL use that course's declared test files

#### Scenario: In-place course is verified
- **WHEN** a module is verified for a course using workspace or chaos mode
- **THEN** the test and regression commands SHALL run from the project workspace for that course only
