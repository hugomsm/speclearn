# Spec Delta

## ADDED Requirements

### Requirement: Recap skill generation across adapters
Every built-in adapter SHALL generate `/slx:recap` guidance and recap behavior in its native command experience.

#### Scenario: Claude Code adapter is generated
- **WHEN** initialization generates the Claude Code adapter
- **THEN** it SHALL create a native `/slx:recap` command alongside the existing `/slx:*` commands
- **AND** SHALL include the recap workflow and automatic post-verification behavior in `/slx:verify`

#### Scenario: GitHub Copilot adapter is generated
- **WHEN** initialization generates the GitHub Copilot adapter
- **THEN** it SHALL create a native `/slx:recap` prompt alongside the existing `/slx:*` prompts
- **AND** SHALL include the recap workflow and automatic post-verification behavior in `/slx:verify`

#### Scenario: Cursor adapter is generated
- **WHEN** initialization generates the Cursor adapter
- **THEN** its consolidated rules SHALL include `/slx:recap` and automatic post-verification behavior

#### Scenario: Antigravity adapter is generated
- **WHEN** initialization generates the Antigravity adapter
- **THEN** it SHALL create a native `/slx:recap` command and include recap guidance in its managed instructions

#### Scenario: Generic Agent adapter is generated
- **WHEN** initialization generates the Generic Agent adapter
- **THEN** it SHALL create a standalone `/slx:recap` skill alongside the existing `/slx:*` skills
- **AND** SHALL include the recap workflow and automatic post-verification behavior in `/slx:verify`

#### Scenario: Recap guidance is generated for any adapter
- **WHEN** an adapter emits recap instructions
- **THEN** those instructions SHALL require evidence from the relevant code and tests
- **AND** SHALL prohibit direct reads or writes under `.speclearn/state/`
- **AND** SHALL direct the mentor to use the supported CLI for course and module progress
- **AND** SHALL describe `auto_recap` as enabled by default and `/slx:recap` as available manually
