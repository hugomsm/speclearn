# course-spec-format Specification

## Purpose
The course specification format defines the canonical, validated structure for SpecLearn course documents and supports deterministic loading from Markdown or YAML sources.

## Requirements

### Requirement: COURSE-SPEC root data
The system SHALL accept course documents with a required schema version, kebab-case identifier, title, author, tier, level, estimated duration, locale metadata, and delivery mode.

#### Scenario: Valid course metadata is loaded
- **WHEN** a course document provides `schema_version: "1.0"`, a kebab-case `id`, title, author, tier, level, positive `estimated_hours`, and optional locale
- **THEN** the loader SHALL return the complete parsed course data
- **AND** an omitted locale SHALL default to `auto`

#### Scenario: Invalid course metadata is rejected
- **WHEN** a required field is missing or a field is outside its allowed value or format
- **THEN** the loader SHALL reject the document with a field-specific validation error

#### Scenario: Course delivery mode is loaded
- **WHEN** a course document specifies `mode: "workspace"` or `mode: "sandbox"`
- **THEN** the loader SHALL return the parsed course data with the specified delivery mode

#### Scenario: Omitted course delivery mode defaults to sandbox
- **WHEN** a course document omits the `mode` field
- **THEN** the loader SHALL default `mode` to `sandbox`

### Requirement: Harness and context configuration
The system SHALL support optional context sources and SHALL apply default harness behavior when harness rules are omitted.

#### Scenario: Harness defaults are applied
- **WHEN** a course omits `harness_rules`
- **THEN** `socratic_mode` SHALL default to `true`, `allow_full_code_spoiler` SHALL default to `false`, and `scratchpad_enabled` SHALL default to `true`

#### Scenario: Context resources are provided
- **WHEN** a course provides MCP resources, mandatory ADR paths, or a reference repository
- **THEN** the loader SHALL retain those values for downstream course compilation

### Requirement: Module graph integrity
The system SHALL require at least one module and SHALL reject prerequisite references that do not exist or create circular dependencies.

#### Scenario: Valid module graph is accepted
- **WHEN** every prerequisite references an existing module and no module dependency cycle exists
- **THEN** the course SHALL be accepted

#### Scenario: Unknown prerequisite is rejected
- **WHEN** a module names a prerequisite that is not present in the course module list
- **THEN** the loader SHALL return a structural validation error naming the unknown prerequisite

#### Scenario: Circular dependency is rejected
- **WHEN** module prerequisites form a direct or indirect cycle
- **THEN** the loader SHALL reject the course as an invalid directed acyclic graph

### Requirement: Module verification metadata
The system SHALL validate module verification definitions, including a non-empty test command, optional regression command, and optional test files and rubric checks.

#### Scenario: Module verification is complete
- **WHEN** a module provides a non-empty `test_command` and validation-compatible verification arrays
- **THEN** the loader SHALL accept the module verification metadata

#### Scenario: Empty test command is rejected
- **WHEN** a module verification test command is empty or contains only whitespace
- **THEN** the loader SHALL reject the module

#### Scenario: Regression command is loaded
- **WHEN** a module provides an optional non-empty `regression_command`
- **THEN** the loader SHALL accept and retain the regression command in verification metadata

### Requirement: Module target files
The system SHALL accept optional target file paths on modules to map learning directly to real repository files.

#### Scenario: Module target files are specified
- **WHEN** a module provides an optional array of non-empty `target_files`
- **THEN** the loader SHALL accept and retain `target_files` in the module structure

### Requirement: Dual-format course loading
The system SHALL load Markdown course documents with YAML frontmatter and pure YAML documents through the same Zod validation pipeline.

#### Scenario: Markdown course is loaded
- **WHEN** the input path ends in `.course.md` or `.md` and contains YAML frontmatter
- **THEN** the loader SHALL parse the frontmatter as course metadata and the Markdown body as `pedagogical_guide`

#### Scenario: YAML course is loaded
- **WHEN** the input path ends in `.course.yaml` or `.yml`
- **THEN** the loader SHALL parse the YAML data and validate it using the same course model

### Requirement: Exported course JSON Schema
The system SHALL generate and publish a versioned JSON Schema for COURSE-SPEC.

#### Scenario: IDE opens the JSON Schema
- **WHEN** the course JSON Schema is requested or discovered through the package
- **THEN** it SHALL describe the supported fields, enum values, defaults, and array constraints for IDE autocomplete

### Requirement: Reference course specification examples
The repository SHALL provide canonical starter course specifications in `examples/` demonstrating both hybrid Markdown (`.course.md`) and pure YAML (`.course.yaml`) formats that validate against the COURSE-SPEC standard.

#### Scenario: Hybrid markdown course example validation
- **WHEN** `speclearn validate` processes `examples/typescript-clean-architecture.course.md`
- **THEN** the validator SHALL successfully load the YAML frontmatter and validate all modules, prerequisites, concepts, and verification commands without error

#### Scenario: Pure YAML course example validation
- **WHEN** `speclearn validate` processes `examples/python-async-resilience.course.yaml`
- **THEN** the validator SHALL successfully load the YAML course structure and validate all modules, prerequisites, concepts, and verification commands without error

#### Scenario: Automated CI validation of starter examples
- **WHEN** the test suite is executed via Vitest or CI
- **THEN** an automated test in `tests/examples.test.ts` SHALL discover and validate every course specification file in `examples/`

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

### Requirement: Chaos delivery mode
COURSE-SPEC SHALL accept `chaos` as a delivery mode for courses that work directly in shared project files.

#### Scenario: Chaos mode is loaded
- **WHEN** a COURSE-SPEC declares `mode: "chaos"`
- **THEN** the loader SHALL preserve `chaos` as the course delivery mode
- **AND** course start and collision checks SHALL treat it as in-place work rather than an isolated sandbox

#### Scenario: Chaos mode is overridden for a session
- **WHEN** the learner starts a chaos-mode course with `--sandbox`, `--workspace`, or `--chaos`
- **THEN** the CLI SHALL apply and report the selected session mode without changing the COURSE-SPEC

