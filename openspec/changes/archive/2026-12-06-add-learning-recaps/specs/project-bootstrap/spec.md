# Spec Delta

## ADDED Requirements

### Requirement: Recap workspace configuration defaults
Workspace initialization SHALL provide recap settings in `.speclearn/config.json` without replacing existing user configuration.

#### Scenario: Workspace is initialized without JSON configuration
- **WHEN** `speclearn init` runs and `.speclearn/config.json` does not exist
- **THEN** initialization SHALL create it with `auto_recap` set to `true` and `track_notes` set to `false`

#### Scenario: Workspace is initialized with valid JSON configuration
- **WHEN** `speclearn init` runs and valid `.speclearn/config.json` exists
- **THEN** initialization SHALL preserve its settings
- **AND** SHALL add `auto_recap: true` or `track_notes: false` only when the corresponding setting is absent

#### Scenario: Existing recap configuration is invalid
- **WHEN** `.speclearn/config.json` contains an invalid `auto_recap` or `track_notes` value
- **THEN** initialization SHALL report the configuration error and SHALL NOT silently replace or normalize the value

### Requirement: Learning note Git tracking
Workspace setup SHALL keep recap notes untracked by default and honor the learner's note-tracking preference.

#### Scenario: Notes are not configured for tracking
- **WHEN** `track_notes` is false or unset
- **THEN** workspace setup SHALL ensure `.speclearn/notes/` is ignored by its managed Git ignore entry

#### Scenario: Notes are configured for tracking
- **WHEN** `track_notes` is true
- **THEN** workspace setup SHALL remove its managed ignore entry for `.speclearn/notes/`
- **AND** SHALL preserve unrelated user-authored ignore rules

#### Scenario: Initialization is repeated
- **WHEN** workspace setup runs repeatedly with the same `track_notes` preference
- **THEN** it SHALL keep the corresponding note ignore behavior without adding duplicate entries
