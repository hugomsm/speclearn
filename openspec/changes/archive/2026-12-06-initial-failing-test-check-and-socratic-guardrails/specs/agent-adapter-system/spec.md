# Spec Delta

## ADDED Requirements

### Requirement: Initial test check and code-output guardrails across adapters
Every built-in adapter SHALL generate consistent Initial Failing Test Check guidance and strict code-output instructions in its `/slx:*` experiences and managed guidance.

#### Scenario: Initial Failing Test Check guidance is generated
- **WHEN** an adapter generates `/slx:propose` or `/slx:start` guidance
- **THEN** the output SHALL require `speclearn verify <module> --baseline` before implementation and explain that it confirms module tests fail before implementation begins
- **AND** SHALL tell the learner, “Test suite already passes with no code written—strengthen test assertions before starting,” and direct the agent to rerun the check

#### Scenario: Code-output limits are generated
- **WHEN** an adapter generates `/slx:start` or `/slx:explain` guidance
- **THEN** the output SHALL prohibit complete module solutions and full production files
- **AND** SHALL limit active-module code output to eight lines per response or interface/type signatures
- **AND** SHALL confine walkthrough examples to `.speclearn/scratchpad/`

#### Scenario: All built-in adapters receive the same guardrails
- **WHEN** Claude Code, GitHub Copilot, Cursor, Antigravity, or Generic Agent output is generated
- **THEN** the Initial Failing Test Check and code-output guardrails SHALL appear in the generated `/slx:*` files or consolidated adapter rules
