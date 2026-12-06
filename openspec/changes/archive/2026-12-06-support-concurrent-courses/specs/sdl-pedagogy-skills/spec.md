# Spec Delta

## ADDED Requirements

### Requirement: Course-aware progress in Socratic skills
The `/slx:*` skills SHALL resolve and retain the learner's selected course through start, status, verification, and skip workflows.

#### Scenario: A learner starts a course
- **WHEN** `/slx:start` activates or resumes a course
- **THEN** it SHALL pass the course ID or unambiguous COURSE-SPEC path to the CLI and retain that course context for subsequent commands
- **AND** SHALL not assume that another course's module with the same ID is the active module

#### Scenario: A learner checks progress
- **WHEN** the learner invokes `/slx:status` or asks for their progress
- **THEN** the mentor SHALL use `speclearn status [course-id]` to inspect the requested course
- **AND** SHALL request course selection when the CLI reports multiple possible courses
- **AND** SHALL never read or write `.speclearn/state/` directly

#### Scenario: A learner verifies or skips a module
- **WHEN** the learner invokes `/slx:verify` or explicitly requests a module skip
- **THEN** the mentor SHALL pass the selected course ID to `speclearn verify` or `speclearn skip`
- **AND** SHALL preserve the existing explicit confirmation rule before any skip

### Requirement: Course collision guidance in start skill
The `/slx:start` skill SHALL explain collision checks and wait for an informed isolation choice before shared project files are changed.

#### Scenario: Starting an isolated sandbox course
- **WHEN** the CLI reports that the course uses its isolated `.speclearn/sandbox/<course-id>/` directory and has no target overlap
- **THEN** the mentor SHALL continue on the current branch without adding an unnecessary branch or worktree

#### Scenario: Starting a course with workspace collisions
- **WHEN** the CLI reports an in-progress course using workspace or chaos mode or reports overlapping target paths
- **THEN** the mentor SHALL explain the conflicting course and paths
- **AND** SHALL present the current-branch option only when targets do not overlap and the isolated branch/worktree option
- **AND** SHALL wait for the learner's choice before continuing

#### Scenario: Course uses chaos mode
- **WHEN** a course is configured for chaos mode
- **THEN** the mentor SHALL explain that edits happen in shared project files and SHALL follow the collision warning before implementation
