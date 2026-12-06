# Spec Delta

## ADDED Requirements

### Requirement: Recap configuration command
The CLI SHALL let learners configure automatic recap generation and whether notes are tracked by Git.

#### Scenario: Automatic recap setting is changed
- **WHEN** the learner runs `speclearn config set auto_recap true` or `false`
- **THEN** the CLI SHALL save the selected value in `.speclearn/config.json` and confirm the setting

#### Scenario: Note tracking setting is changed
- **WHEN** the learner runs `speclearn config set track_notes true` or `false`
- **THEN** the CLI SHALL save the selected value in `.speclearn/config.json`
- **AND** SHALL synchronize the managed `.speclearn/notes/` Git ignore entry with the selected value
- **AND** SHALL confirm the setting

#### Scenario: An unsupported recap setting value is supplied
- **WHEN** the learner supplies a value other than `true` or `false`
- **THEN** the CLI SHALL report the accepted values and SHALL leave configuration unchanged

### Requirement: Course notes command
The CLI SHALL provide `speclearn notes [course-id]` to display saved Markdown notes without modifying them.

#### Scenario: Notes are requested for the active course
- **WHEN** the learner runs `speclearn notes` and an active course is available
- **THEN** the CLI SHALL print that course's notes as clean Markdown

#### Scenario: Notes are requested for a specified course
- **WHEN** the learner runs `speclearn notes <course-id>`
- **THEN** the CLI SHALL print the specified course's notes as clean Markdown

#### Scenario: Notes or active course are unavailable
- **WHEN** the selected course has no notes, or no active course exists and no course ID was supplied
- **THEN** the CLI SHALL report the issue and provide the expected notes path or instructions to specify a course
