# Spec Delta

## ADDED Requirements

### Requirement: Add a reusable course
The CLI SHALL expose `speclearn add <source> [--force]` to validate and install a reusable COURSE-SPEC package.

#### Scenario: A local or remote source is installed
- **WHEN** the learner runs `speclearn add <source>` with a supported local path, GitHub source, or HTTPS raw-file URL
- **THEN** the CLI SHALL validate the staged course with `speclearn lint` before reporting a successful installation

#### Scenario: An installed course would be replaced
- **WHEN** the source COURSE-SPEC ID already exists and `--force` is not supplied
- **THEN** the CLI SHALL ask for confirmation interactively or report that `--force` is required in non-interactive use

#### Scenario: The source or validation fails
- **WHEN** the source cannot be resolved, is invalid, or fails lint
- **THEN** the CLI SHALL report the failure and SHALL NOT claim installation succeeded

### Requirement: List installed courses
The CLI SHALL expose `speclearn list` to show installed COURSE-SPEC files and their aggregate progress status.

#### Scenario: Installed courses are listed
- **WHEN** the learner runs `speclearn list`
- **THEN** the CLI SHALL display each course's ID, title, status, and completed and skipped module counts where applicable

#### Scenario: No courses are installed
- **WHEN** no valid course files are installed under `.speclearn/specs/`
- **THEN** the CLI SHALL report that no installed courses were found and explain how to add one
