# Spec Delta

## ADDED Requirements

### Requirement: Progress-state and explicit-skip guardrails
Every built-in adapter SHALL generate shared guardrails that prohibit coding agents from directly reading or writing `.speclearn/state/`, restrict module completion, verification-evidence, and skip transitions to `speclearn verify` or `speclearn skip`, and allow CLI workspace/course setup through `speclearn init` and `speclearn start`.

#### Scenario: Adapter instructions are generated
- **WHEN** an adapter generates `/slx:*` skills or managed guardrails
- **THEN** its output SHALL state that module completion, verification evidence, and skip transitions may only be changed through `speclearn verify` or `speclearn skip`
- **AND** SHALL prohibit direct reads and writes under `.speclearn/state/`
- **AND** MAY direct agents to use `speclearn init` or `speclearn start` for CLI-managed workspace and course setup

#### Scenario: Learner requests a skip through an adapter
- **WHEN** a learner explicitly asks an agent to skip one or more modules
- **THEN** the generated instructions SHALL require the agent to confirm each requested skip before running `speclearn skip`
- **AND** the confirmation SHALL state that the module will be recorded as skipped, not verified or completed

#### Scenario: Guardrails reach every built-in harness
- **WHEN** Claude Code, GitHub Copilot, Cursor, Antigravity, or Generic Agent output is generated
- **THEN** the state-access and skip-confirmation guardrails SHALL appear in the generated `/slx:start` guidance and the adapter's managed or consolidated instructions
