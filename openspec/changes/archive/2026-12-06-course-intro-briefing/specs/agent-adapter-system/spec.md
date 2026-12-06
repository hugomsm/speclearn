# Spec Delta

## ADDED Requirements

### Requirement: Course introduction guidance across adapters
Every built-in adapter SHALL generate `/slx:start` guidance that follows the resolved course introduction decision.

#### Scenario: Adapter generates start guidance
- **WHEN** an adapter generates its `/slx:start` experience
- **THEN** the output SHALL describe the concise course briefing, its required content, and when to skip it
- **AND** SHALL explain how `--intro` and `--no-intro` override the saved preference for one start

#### Scenario: All built-in adapters are generated
- **WHEN** Claude Code, GitHub Copilot, Cursor, Antigravity, or Generic Agent output is generated
- **THEN** each adapter's `/slx:start` experience SHALL include the same course introduction behavior and configuration guidance
