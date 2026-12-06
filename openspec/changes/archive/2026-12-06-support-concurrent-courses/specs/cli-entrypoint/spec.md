# Spec Delta

## ADDED Requirements

### Requirement: Course selection for progress commands
The CLI SHALL let learners select the course whose independent progress a command reads or changes.

#### Scenario: Status selects a course
- **WHEN** the learner runs `speclearn status <course-id>`
- **THEN** the CLI SHALL render progress only for the selected course

#### Scenario: Start selects an installed or supplied course
- **WHEN** the learner runs `speclearn start <course-id-or-path>`
- **THEN** the CLI SHALL resolve the course by ID or COURSE-SPEC path and create or resume only that course's progress

#### Scenario: Verify selects a course
- **WHEN** the learner runs `speclearn verify [module-id] --course <course-id>` or `speclearn verify --all --course <course-id>`
- **THEN** the CLI SHALL run module verification or the audit only against the selected course

#### Scenario: Skip selects a course
- **WHEN** the learner runs `speclearn skip <module-id> --course <course-id>`
- **THEN** the CLI SHALL update only the selected course's module state

#### Scenario: A single course can be inferred
- **WHEN** a progress command omits its course selection and exactly one course has been started
- **THEN** the CLI SHALL use that course without requiring an extra prompt

#### Scenario: Multiple courses need selection
- **WHEN** a progress command omits its course selection and multiple courses have been started
- **THEN** the CLI SHALL prompt the learner to choose a course in an interactive terminal
- **AND** SHALL list available course IDs and require an explicit choice in non-interactive use

#### Scenario: A selected course cannot be resolved
- **WHEN** an explicit course ID or path does not match an installed or started course
- **THEN** the CLI SHALL report the unresolved selection and SHALL NOT read or update another course's progress

### Requirement: Course-scoped verification options
Verification options SHALL remain scoped to one selected course, including initial checks and course-wide audits.

#### Scenario: Initial test check identifies its course
- **WHEN** the learner runs `speclearn verify <module-id> --baseline --course <course-id>`
- **THEN** the CLI SHALL check that module in the selected course and store its initial test-failure evidence there

#### Scenario: Course audit requires an unambiguous course
- **WHEN** the learner runs `speclearn verify --all` without a course selection
- **THEN** the CLI SHALL infer the only started course or request a selection when multiple courses exist
- **AND** SHALL NOT audit modules from other courses in the same invocation

#### Scenario: Course-specific state is reported
- **WHEN** status, verification, or skip completes
- **THEN** its output SHALL identify the selected course so similarly named modules in other courses are not confused
