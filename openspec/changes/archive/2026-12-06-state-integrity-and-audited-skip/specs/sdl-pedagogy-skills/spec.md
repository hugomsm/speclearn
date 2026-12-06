# Spec Delta

## ADDED Requirements

### Requirement: Progress-state access and learner-directed skips
Every `/slx:*` skill SHALL prohibit direct reads or writes of `.speclearn/state/`; module completion, verification evidence, and skip transitions SHALL use only `speclearn verify` or `speclearn skip`. CLI setup through `speclearn init` and `speclearn start` MAY initialize workspace and active-course state.

#### Scenario: Skill needs progress information
- **WHEN** an agent skill needs to inspect or change learning progress
- **THEN** it SHALL use the supported SpecLearn CLI and SHALL NOT read or write files under `.speclearn/state/` directly
- **AND** it MAY use `speclearn init` or `speclearn start` for their workspace and course setup behavior

#### Scenario: Learner explicitly asks to skip modules
- **WHEN** the learner explicitly asks to skip one or more modules
- **THEN** the agent SHALL confirm the requested modules before running `speclearn skip` for each one
- **AND** the confirmation SHALL explain that each module will be recorded as `skipped`, not verified or completed

#### Scenario: Learner has not asked to skip
- **WHEN** the learner has not explicitly asked to skip a module
- **THEN** the agent SHALL NOT initiate a skip, even if a diagnostic suggests mastery

### Requirement: Course-wide audit skill guidance
The `/slx:verify` skill SHALL offer the course-wide audit command when the learner requests re-verification of completed work.

#### Scenario: Learner requests an audit
- **WHEN** the learner requests an audit or re-verification of all completed modules
- **THEN** the agent SHALL run `speclearn verify --all` and explain the reported completed, skipped, and invalidated outcomes without editing progress state directly
