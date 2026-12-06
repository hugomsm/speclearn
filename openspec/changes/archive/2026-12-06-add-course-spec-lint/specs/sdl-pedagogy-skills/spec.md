# Spec Delta

## MODIFIED Requirements

### Requirement: Propose skill workflow
The `/slx:propose` skill SHALL inspect the repository, ask no more than three calibration questions, generate a COURSE-SPEC in the selected format, and validate and lint the exact output file.

#### Scenario: Repository author proposes a course
- **WHEN** the agent receives `/slx:propose`
- **THEN** it SHALL inspect the repository stack, structure, and configured MCP resources
- **AND** SHALL ask no more than three concise questions for missing target level, learning outcome, delivery mode (`sandbox` vs `workspace` if not specified via flag or prompt), or Markdown versus YAML preference
- **AND** SHALL not invent repository resources, test files, or verification commands

#### Scenario: Course spec is generated
- **WHEN** repository context and calibration answers are available
- **THEN** the agent SHALL generate `.speclearn/specs/<id>.course.md` or `.speclearn/specs/<id>.course.yaml`, using a kebab-case course ID as the filename
- **AND** SHALL separate universal concepts from architecture-specific context
- **AND** SHALL include all required COURSE-SPEC metadata, at least one valid module, and a non-empty tutor guidance section for Markdown courses

#### Scenario: Generated spec is validated
- **WHEN** the course file has been generated
- **THEN** the skill SHALL run `npx speclearn validate <path>` or its equivalent package invocation
- **AND** SHALL fix reported issues and rerun validation before declaring the proposal ready
- **AND** SHALL report validation failures or an unavailable validator instead of claiming success

#### Scenario: Generated spec is linted
- **WHEN** the course file has passed COURSE-SPEC validation
- **THEN** the skill SHALL run `npx speclearn lint <path>` or its equivalent package invocation on that exact file
- **AND** SHALL resolve lint errors and rerun lint before declaring the proposal ready
- **AND** SHALL review and report any remaining warnings without claiming that static checks prove test quality
- **AND** SHALL not use `--check-tests` unless the learner explicitly requests the live test check

#### Scenario: Existing course path is selected
- **WHEN** the generated course ID maps to an existing output file
- **THEN** the skill SHALL ask whether to update that course or choose another ID before writing

#### Scenario: Workspace delivery mode is proposed via flag or intent
- **WHEN** `/slx:propose` receives `--workspace` or detects feature-delivery intent from prompt context or existing architecture decisions
- **THEN** the skill SHALL generate a `mode: workspace` COURSE-SPEC mapping module work directly to real repository `target_files`
