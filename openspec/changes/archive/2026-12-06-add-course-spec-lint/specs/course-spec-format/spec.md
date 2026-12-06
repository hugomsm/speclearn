# Spec Delta

## ADDED Requirements

### Requirement: Lint preserves COURSE-SPEC 1.0 compatibility
Lint SHALL interpret course quality requirements through the existing COURSE-SPEC 1.0 fields without requiring renamed or newly introduced schema keys.

#### Scenario: Existing COURSE-SPEC 1.0 fields are linted
- **WHEN** a valid version 1.0 course is linted
- **THEN** the linter SHALL use `id` as the course identifier, module `universal_concepts` and `arch_context` as learning-objective evidence, `rubric_checks` as acceptance criteria, and `verification.test_command` as the module verification command
- **AND** SHALL not require `course_id`, `learning_objectives`, `acceptance_criteria`, or `verify_command` fields

#### Scenario: The optional delivery mode is omitted
- **WHEN** a version 1.0 course omits `mode`
- **THEN** lint SHALL report a warning that the schema default of `sandbox` is being used
- **AND** SHALL preserve the existing loader behavior
