# Spec Delta

## ADDED Requirements

### Requirement: Recap skill workflow
The `/slx:recap` skill SHALL create a concise, evidence-based learning note for an active or completed module.

#### Scenario: Learner requests a recap
- **WHEN** the learner invokes `/slx:recap`
- **THEN** the mentor SHALL use `speclearn status` to identify the relevant course and active or completed module
- **AND** SHALL inspect the relevant code and tests before writing the recap
- **AND** SHALL create or update that module's entry in `.speclearn/notes/<course-id>.md`
- **AND** SHALL cover the core problem and concept, implementation decisions, and pitfalls or edge cases avoided

#### Scenario: Progress context is unavailable
- **WHEN** the mentor cannot determine a course or module from supported CLI output
- **THEN** it SHALL ask the learner to select the course or module before writing a note

#### Scenario: Recap evidence is incomplete
- **WHEN** the relevant implementation or tests do not support a requested recap detail
- **THEN** the mentor SHALL identify the missing evidence and SHALL not fabricate decisions or pitfalls

### Requirement: Post-verification recap guidance
The `/slx:verify` skill SHALL follow the `auto_recap` preference after successful module verification.

#### Scenario: Automatic recap is enabled after verification
- **WHEN** `speclearn verify` exits successfully and `auto_recap` is true or unset
- **THEN** the mentor SHALL generate or update a concise six-to-ten-line recap for the verified module
- **AND** SHALL continue the normal verification feedback and learning-path update

#### Scenario: Automatic recap is disabled after verification
- **WHEN** `speclearn verify` exits successfully and `auto_recap` is false
- **THEN** the mentor SHALL not generate a recap automatically
- **AND** SHALL offer `/slx:recap` as an optional next step

#### Scenario: Verification fails
- **WHEN** `speclearn verify` exits unsuccessfully
- **THEN** the mentor SHALL not generate an automatic recap for that attempt

#### Scenario: Recap workflow needs progress state
- **WHEN** a recap skill needs course or module progress
- **THEN** it SHALL use the supported SpecLearn CLI and SHALL NOT read or write `.speclearn/state/` directly
