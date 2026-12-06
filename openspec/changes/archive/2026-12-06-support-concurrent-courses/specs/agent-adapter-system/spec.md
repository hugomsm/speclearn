# Spec Delta

## ADDED Requirements

### Requirement: Course-aware status and progress guidance across adapters
Every built-in adapter SHALL generate `/slx:status` and course-selection guidance for starting, checking, and verifying concurrent courses.

#### Scenario: Claude Code commands are generated
- **WHEN** initialization generates the Claude Code adapter
- **THEN** it SHALL create `.claude/commands/slx/status.md`
- **AND** SHALL update `/slx:start` and `/slx:verify` to pass or resolve a course ID

#### Scenario: GitHub Copilot prompts are generated
- **WHEN** initialization generates the GitHub Copilot adapter
- **THEN** it SHALL create `.github/prompts/slx-status.prompt.md`
- **AND** SHALL update `/slx:start` and `/slx:verify` to pass or resolve a course ID

#### Scenario: Antigravity commands are generated
- **WHEN** initialization generates the Antigravity adapter
- **THEN** it SHALL create `.gemini/commands/slx-status.md`
- **AND** SHALL update `/slx:start` and `/slx:verify` to pass or resolve a course ID

#### Scenario: Cursor rules are generated
- **WHEN** initialization generates the Cursor adapter
- **THEN** its consolidated rules SHALL include `/slx:status` and course-aware start and verification guidance

#### Scenario: Generic Agent skills are generated
- **WHEN** initialization generates the Generic Agent adapter
- **THEN** it SHALL create `.agents/skills/slx-status/SKILL.md`
- **AND** SHALL update `/slx:start` and `/slx:verify` to pass or resolve a course ID

#### Scenario: Status guidance handles course selection
- **WHEN** an adapter's `/slx:status`, `/slx:start`, or `/slx:verify` guidance needs course progress
- **THEN** it SHALL use the supported CLI to select or list courses and pass the selected course ID to progress commands
- **AND** SHALL never read or write `.speclearn/state/` directly

#### Scenario: A workspace collision is reported
- **WHEN** the CLI reports a collision risk while a learner starts a course
- **THEN** the mentor SHALL explain the conflicting course or target paths and present the available current-branch or isolated branch/worktree choice
- **AND** SHALL wait for the learner's choice before continuing
