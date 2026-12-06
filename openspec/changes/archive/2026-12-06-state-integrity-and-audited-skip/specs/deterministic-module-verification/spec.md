# Spec Delta

## ADDED Requirements

### Requirement: Course-wide verification audit
The verifier SHALL audit completed modules in the active course by re-running their declared automated checks and validating their locked test-file hashes.

#### Scenario: All completed modules are audited
- **WHEN** the learner runs `speclearn verify --all`
- **THEN** the CLI SHALL re-run each completed module's declared test command and any required regression command
- **AND** SHALL validate each module's locked test-file hashes before accepting the audit

#### Scenario: A completed module fails its audit
- **WHEN** an audited module's test command, regression command, or test-file integrity check fails
- **THEN** the CLI SHALL invalidate that module's completion so it no longer satisfies prerequisites
- **AND** SHALL report the failed module and reason without presenting it as completed

#### Scenario: A module is skipped
- **WHEN** `speclearn verify --all` encounters a module with a valid `skipped` state
- **THEN** the CLI SHALL not run tests for that module or change its skipped state
- **AND** SHALL identify it as skipped, distinct from audited completion

#### Scenario: Audit reports course outcomes
- **WHEN** the course-wide audit finishes
- **THEN** the CLI SHALL report each audited module as completed or invalidated and each bypassed module as skipped
- **AND** SHALL return a non-zero process status if any completed module fails its audit
