# learning-recap-notes Specification

## Purpose

Learning recap notes preserve a concise record of a learner's work, decisions, and lessons so they can revisit completed or active course modules later.

## Requirements

### Requirement: Structured module recap notes
The recap workflow SHALL create or update a Markdown learning note for a course and module using the learner's actual code and tests.

#### Scenario: A module recap is created
- **WHEN** the learner requests `/slx:recap` for an active or completed module
- **THEN** the mentor SHALL review the module context through the supported CLI and inspect the relevant code and tests
- **AND** SHALL write a concise entry under `.speclearn/notes/<course-id>.md`
- **AND** SHALL cover the core problem and concept, implementation decisions, and pitfalls or edge cases avoided
- **AND** SHALL not read or write files under `.speclearn/state/` directly

#### Scenario: An existing module recap is updated
- **WHEN** a recap already exists for the selected module
- **THEN** the mentor SHALL update that module's entry instead of appending a duplicate
- **AND** SHALL preserve entries for other modules in the course

#### Scenario: A recap is requested without enough implementation evidence
- **WHEN** the selected module has no relevant learner-authored code or tests to review
- **THEN** the mentor SHALL say what evidence is missing and SHALL NOT invent implementation decisions or pitfalls

### Requirement: Automatic recap after verification
Successful module verification SHALL trigger a concise recap when `auto_recap` is enabled.

#### Scenario: Automatic recap is enabled
- **WHEN** `speclearn verify` completes successfully and `auto_recap` is true
- **THEN** the `/slx:verify` workflow SHALL generate or update a concise six-to-ten-line note for the verified module

#### Scenario: Automatic recap is disabled
- **WHEN** `speclearn verify` completes successfully and `auto_recap` is false
- **THEN** the verification workflow SHALL not generate a note automatically
- **AND** the learner SHALL still be able to request `/slx:recap` manually

#### Scenario: Verification does not succeed
- **WHEN** module verification exits unsuccessfully
- **THEN** the workflow SHALL not generate an automatic recap for that verification attempt

### Requirement: Course notes command
The CLI SHALL display a course's existing Markdown learning notes in a clean, reusable terminal format.

#### Scenario: Notes are displayed for the active course
- **WHEN** the learner runs `speclearn notes` without a course ID
- **THEN** the CLI SHALL display the notes for the active course

#### Scenario: Notes are displayed for a selected course
- **WHEN** the learner runs `speclearn notes <course-id>`
- **THEN** the CLI SHALL display the selected course's notes without modifying them

#### Scenario: Notes do not exist
- **WHEN** the requested course has no note file
- **THEN** the CLI SHALL report that no notes exist and identify the expected notes path

### Requirement: Note tracking preference
Generated notes SHALL be ignored by version control by default, with an explicit configuration option to track them.

#### Scenario: Note tracking is disabled
- **WHEN** `track_notes` is false or unset
- **THEN** workspace setup SHALL ignore `.speclearn/notes/` in Git

#### Scenario: Note tracking is enabled
- **WHEN** `track_notes` is true
- **THEN** workspace setup SHALL ensure `.speclearn/notes/` is not ignored by its managed Git ignore entries
- **AND** SHALL preserve unrelated user-authored ignore rules
