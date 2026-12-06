# Spec Delta

## ADDED Requirements

### Requirement: Chaos delivery mode
COURSE-SPEC SHALL accept `chaos` as a delivery mode for courses that work directly in shared project files.

#### Scenario: Chaos mode is loaded
- **WHEN** a COURSE-SPEC declares `mode: "chaos"`
- **THEN** the loader SHALL preserve `chaos` as the course delivery mode
- **AND** course start and collision checks SHALL treat it as in-place work rather than an isolated sandbox

#### Scenario: Chaos mode is overridden for a session
- **WHEN** the learner starts a chaos-mode course with `--sandbox`, `--workspace`, or `--chaos`
- **THEN** the CLI SHALL apply and report the selected session mode without changing the COURSE-SPEC
