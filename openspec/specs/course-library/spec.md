# course-library Specification

## Purpose

The course library lets learners safely reuse COURSE-SPEC courses shared locally or remotely and discover their installed courses alongside current learning progress.

## Requirements

### Requirement: Resolve supported course sources
The course library SHALL resolve a local course file or directory, GitHub shorthand, GitHub URL, or direct HTTPS course-file URL.

#### Scenario: A local course file is supplied
- **WHEN** the learner runs `speclearn add <path>` with a supported COURSE-SPEC file path
- **THEN** the CLI SHALL load that document as the course to install

#### Scenario: A local course directory is supplied
- **WHEN** the learner runs `speclearn add <path>` with a directory containing a COURSE-SPEC and accompanying harness
- **THEN** the CLI SHALL identify exactly one course document and its accompanying files
- **AND** SHALL report an actionable error if the directory contains no course or multiple ambiguous course documents

#### Scenario: A GitHub shorthand or URL is supplied
- **WHEN** the learner supplies `github:<owner>/<repo>/<path>` or a supported HTTPS GitHub URL
- **THEN** the CLI SHALL resolve the referenced repository content and select the requested course file or directory

#### Scenario: A direct raw URL is supplied
- **WHEN** the learner supplies a direct HTTPS URL to a supported COURSE-SPEC file
- **THEN** the CLI SHALL fetch the file as untrusted content for validation and staging

#### Scenario: An unsupported or invalid source is supplied
- **WHEN** the source uses an unsupported protocol, cannot be resolved, or does not identify a COURSE-SPEC
- **THEN** the CLI SHALL report the source and failure clearly and SHALL NOT modify installed courses

### Requirement: Safely stage course packages
The course library SHALL install a course document and its bundled harness without executing source-controlled commands or writing outside the course destination.

#### Scenario: A valid package is staged
- **WHEN** a local directory or remote course directory contains one valid COURSE-SPEC and accompanying regular files
- **THEN** the CLI SHALL preserve their relative layout under `.speclearn/specs/<course-id>/`
- **AND** SHALL exclude Git metadata, dependency directories, and SpecLearn learner state

#### Scenario: A bundle contains unsafe filesystem entries
- **WHEN** a source contains symbolic links, path traversal entries, or paths that resolve outside the package root
- **THEN** the CLI SHALL reject the unsafe entries and SHALL NOT write outside a temporary staging area or the selected course destination

#### Scenario: Installing untrusted content
- **WHEN** the CLI downloads, stages, validates, or installs a course
- **THEN** it SHALL NOT execute package scripts, hooks, test commands, or other course-provided commands

### Requirement: Validate before final installation
The course library SHALL use `speclearn lint` to validate the staged COURSE-SPEC before making it available as an installed course.

#### Scenario: A staged course passes lint
- **WHEN** the staged course has no lint errors
- **THEN** the CLI SHALL make the staged package available under its COURSE-SPEC `id`

#### Scenario: A staged course has lint errors
- **WHEN** lint reports an error for the staged COURSE-SPEC
- **THEN** the CLI SHALL report the diagnostics and SHALL NOT finalize or replace an installed course

#### Scenario: Validation completes
- **WHEN** source resolution or staged validation fails
- **THEN** the CLI SHALL clean up temporary staging data and preserve any previously installed course

### Requirement: Handle installed course conflicts
The course library SHALL prevent silent replacement of an installed course with the same COURSE-SPEC ID.

#### Scenario: An installed course has the same ID
- **WHEN** the selected course ID already exists under `.speclearn/specs/`
- **THEN** the CLI SHALL ask for confirmation before replacing it in an interactive terminal
- **AND** SHALL require `--force` to replace it in non-interactive use

#### Scenario: Replacement is explicitly accepted
- **WHEN** the learner confirms replacement or supplies `--force`
- **THEN** the CLI SHALL replace only the selected course after the new package passes lint
- **AND** SHALL preserve progress state and files belonging to other installed courses

#### Scenario: Replacement is declined
- **WHEN** the learner declines the overwrite prompt
- **THEN** the CLI SHALL leave the existing course and workspace unchanged

### Requirement: List installed courses and progress
The course library SHALL list installed courses and their aggregate progress without changing learner state.

#### Scenario: Installed courses are listed
- **WHEN** the learner runs `speclearn list`
- **THEN** the CLI SHALL list each installed course's ID, title, and one status: `not_started`, `in_progress`, or `completed`
- **AND** SHALL display completed and skipped module counts separately when progress exists

#### Scenario: Course has not been started
- **WHEN** an installed course has no matching progress entry
- **THEN** its status SHALL be `not_started`

#### Scenario: Course is in progress
- **WHEN** a started course has modules that are not all completed or skipped
- **THEN** its status SHALL be `in_progress`

#### Scenario: All course modules are resolved
- **WHEN** every module in a started course is completed or skipped
- **THEN** its aggregate status SHALL be `completed`
- **AND** skipped modules SHALL remain counted separately and SHALL NOT be described as verified

#### Scenario: Legacy or multi-course state is read
- **WHEN** the progress file uses the legacy single-course structure or the `courses.<course_id>` structure
- **THEN** listing SHALL read the matching course status from either structure
- **AND** SHALL NOT migrate or write progress state

#### Scenario: Course files cannot be loaded
- **WHEN** an installed course document is missing or invalid
- **THEN** the CLI SHALL identify that course and report the load error rather than omitting it silently
