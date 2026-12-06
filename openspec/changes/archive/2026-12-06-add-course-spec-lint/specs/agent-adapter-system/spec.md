# Spec Delta

## ADDED Requirements

### Requirement: COURSE-SPEC lint guidance across adapters
Every built-in adapter SHALL include the same automatic COURSE-SPEC lint step in its `/slx:propose` experience.

#### Scenario: Claude Code propose command is generated
- **WHEN** initialization generates the Claude Code adapter
- **THEN** its `/slx:propose` command SHALL lint the exact generated course file after schema validation

#### Scenario: GitHub Copilot propose prompt is generated
- **WHEN** initialization generates the GitHub Copilot adapter
- **THEN** its `/slx:propose` prompt SHALL lint the exact generated course file after schema validation

#### Scenario: Cursor rules are generated
- **WHEN** initialization generates the Cursor adapter
- **THEN** its `/slx:propose` guidance SHALL lint the exact generated course file after schema validation

#### Scenario: Antigravity commands are generated
- **WHEN** initialization generates the Antigravity adapter
- **THEN** its `/slx:propose` command SHALL lint the exact generated course file after schema validation

#### Scenario: Generic Agent skills are generated
- **WHEN** initialization generates the Generic Agent adapter
- **THEN** its `/slx:propose` skill SHALL lint the exact generated course file after schema validation

#### Scenario: Propose guidance reports lint outcomes
- **WHEN** any generated `/slx:propose` experience runs lint
- **THEN** it SHALL resolve errors and rerun lint before declaring the course ready
- **AND** SHALL report remaining warnings without claiming that static lint proves test quality
- **AND** SHALL not run `--check-tests` unless the learner explicitly requests the live test check
