# project-bootstrap Specification

## Purpose
Project bootstrap initializes a SpecLearn workspace and provides interactive or deterministic setup for supported coding-agent harnesses.

## Requirements

### Requirement: Interactive initialization
The CLI SHALL provide an interactive `init` command that uses terminal prompts with assistant auto-detection, keyboard selection, and visual progress feedback to create the local SpecLearn workspace.

#### Scenario: User initializes interactively
- **WHEN** the user runs `speclearn init` in an interactive terminal
- **THEN** the CLI SHALL display a structured initialization header
- **AND** SHALL inspect the workspace for existing agent directories (`.claude/`, `.github/`, `.gemini/`, `.cursor/`, `.agents/`)
- **AND** SHALL present supported coding-agent choices with detected agents preselected
- **AND** SHALL display destination path hints for each agent option
- **AND** SHALL show progress feedback while bootstrapping selected adapters
- **AND** SHALL create only the adapters selected by the user

#### Scenario: Interactive selection is cancelled
- **WHEN** the user cancels or declines initialization
- **THEN** the CLI SHALL leave the workspace unchanged and SHALL exit without reporting a successful initialization

### Requirement: Non-interactive initialization
The CLI SHALL support `--agents` with a comma-separated agent list and `--yes` for unattended initialization.

#### Scenario: Supported agents are declared
- **WHEN** the user runs `speclearn init --agents claude,copilot,antigravity,cursor,generic --yes`
- **THEN** the CLI SHALL initialize the workspace and generate outputs for every supported selected agent

#### Scenario: Unsupported agent is declared
- **WHEN** the `--agents` value contains an unknown agent identifier
- **THEN** the CLI SHALL reject the initialization with a clear list of supported identifiers

### Requirement: Local workspace layout
Initialization SHALL create `.speclearn/specs/`, `.speclearn/state/`, `.speclearn/scratchpad/`, `.speclearn/config.yaml`, and the packaged `.speclearn/course-spec.v1.schema.json`.

#### Scenario: Workspace does not exist
- **WHEN** initialization creates a workspace for the first time
- **THEN** every required directory and configuration file SHALL exist after the command completes
- **AND** the COURSE-SPEC JSON Schema SHALL be copied from the installed SpecLearn package

#### Scenario: Workspace already exists
- **WHEN** initialization runs again in an initialized workspace
- **THEN** existing user files SHALL be preserved and missing SpecLearn structure SHALL be restored without duplicate managed content
- **AND** the managed COURSE-SPEC JSON Schema SHALL be refreshed from the installed package version

### Requirement: Git ignore management
Initialization SHALL ignore transient state and scratchpad data while keeping course specifications trackable.

#### Scenario: Git ignore is updated
- **WHEN** initialization finds or creates `.gitignore`
- **THEN** it SHALL include `.speclearn/state/` and `.speclearn/scratchpad/`
- **AND** it SHALL not ignore `.speclearn/specs/`

#### Scenario: Initialization is repeated
- **WHEN** `.gitignore` already contains the required entries
- **THEN** initialization SHALL not add duplicate entries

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
