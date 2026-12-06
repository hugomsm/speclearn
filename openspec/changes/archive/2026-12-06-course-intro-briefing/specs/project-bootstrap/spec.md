# Spec Delta

## ADDED Requirements

### Requirement: Course introduction preference configuration
SpecLearn SHALL store the course introduction preference in `.speclearn/config.json` without replacing the existing `.speclearn/config.yaml`.

#### Scenario: Workspace is initialized without JSON configuration
- **WHEN** `speclearn init` runs and `.speclearn/config.json` does not exist
- **THEN** initialization SHALL create it with `course_intro` set to `"new-course"`
- **AND** SHALL preserve the existing YAML configuration and other user files

#### Scenario: Workspace is initialized with JSON configuration
- **WHEN** `speclearn init` runs and a valid `.speclearn/config.json` already exists
- **THEN** initialization SHALL preserve its user settings
- **AND** SHALL add the default `course_intro: "new-course"` only when that setting is absent

#### Scenario: Existing JSON configuration is invalid
- **WHEN** `.speclearn/config.json` exists but cannot be parsed or has an invalid `course_intro` value
- **THEN** initialization SHALL report the configuration error and SHALL NOT silently replace the file
