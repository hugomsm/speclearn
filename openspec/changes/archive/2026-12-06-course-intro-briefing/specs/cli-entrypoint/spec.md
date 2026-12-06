# Spec Delta

## ADDED Requirements

### Requirement: Course introduction configuration command
The CLI SHALL let learners set the course introduction preference to `new-course`, `first-time`, or `never`.

#### Scenario: A valid preference is set
- **WHEN** the learner runs `speclearn config set course_intro <mode>` with a supported mode
- **THEN** the CLI SHALL save the preference in `.speclearn/config.json` and confirm the selected mode

#### Scenario: An unsupported preference is set
- **WHEN** the learner supplies a value other than `new-course`, `first-time`, or `never`
- **THEN** the CLI SHALL report the supported values and SHALL leave configuration unchanged

### Requirement: Course introduction decision and overrides
The CLI SHALL resolve whether a course briefing is due using the saved preference, course history, and any per-invocation override.

#### Scenario: New-course preference is resolved
- **WHEN** the saved preference is `new-course`
- **THEN** `speclearn start <course>` SHALL request an introduction for a course not previously started and skip it for a resumed course

#### Scenario: First-time preference is resolved
- **WHEN** the saved preference is `first-time`
- **THEN** `speclearn start <course>` SHALL request an introduction only for the repository's first course start

#### Scenario: Never preference is resolved
- **WHEN** the saved preference is `never`
- **THEN** `speclearn start <course>` SHALL skip the introduction

#### Scenario: Introduction is forced or suppressed for one start
- **WHEN** the learner runs `speclearn start <course> --intro` or `--no-intro`
- **THEN** the CLI SHALL show or suppress the introduction for that invocation regardless of the saved preference
- **AND** SHALL not change the saved preference

#### Scenario: Start reports its resolved decision
- **WHEN** `speclearn start <course>` completes course activation
- **THEN** its result SHALL clearly indicate whether `/slx:start` should show the briefing
- **AND** conflicting `--intro` and `--no-intro` options SHALL be rejected with a clear error
