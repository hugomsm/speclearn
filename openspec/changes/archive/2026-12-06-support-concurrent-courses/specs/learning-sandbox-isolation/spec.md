# Spec Delta

## MODIFIED Requirements

### Requirement: Sandbox isolation strategy
The CLI SHALL isolate sandbox work under a course-specific directory by default and SHALL offer branch or worktree isolation when shared-workspace risks require it.

#### Scenario: Git branch isolation is available
- **WHEN** the learner chooses branch isolation for a course in a Git repository
- **THEN** the CLI SHALL create or reuse an isolated `speclearn/<course-id>` branch without overwriting another course's progress
- **AND** SHALL report Git failures before changing that course's progress

#### Scenario: Directory isolation is available
- **WHEN** the learner starts a course in sandbox mode without choosing branch or worktree isolation
- **THEN** the CLI SHALL use `.speclearn/sandbox/<course-id>/` on the current branch or in a non-Git workspace
- **AND** SHALL place that course's generated exercises, test harnesses, scratch work, and temporary artifacts beneath that directory
- **AND** SHALL keep another course's sandbox contents separate

#### Scenario: Workspace mode operates in place
- **WHEN** the active course has effective session mode `workspace`
- **THEN** the CLI SHALL leave declared project files in place and SHALL not redirect them to the sandbox directory
- **AND** SHALL run the course-collision check before any project files are changed

## ADDED Requirements

### Requirement: Course collision detection
The CLI SHALL detect same-branch conflicts with other in-progress courses before allowing a course to modify shared project files.

#### Scenario: Isolated sandbox courses have no target overlap
- **WHEN** another in-progress course is on the current branch and both courses use separate sandbox directories with no overlapping declared targets
- **THEN** the CLI SHALL allow the new course to start on the current branch without an additional confirmation

#### Scenario: Workspace or chaos course shares the current branch
- **WHEN** another in-progress course is on the current branch and either course uses `workspace` or `chaos` mode
- **THEN** the CLI SHALL warn before the new course changes files and offer to continue on the current branch or isolate the course in a branch or worktree
- **AND** SHALL allow continuing on the current branch only when the target areas do not overlap

#### Scenario: Course targets overlap
- **WHEN** declared file or directory targets overlap another in-progress course on the current branch
- **THEN** the CLI SHALL identify the conflicting course and paths before modifying files
- **AND** SHALL require branch or worktree isolation before continuing on that branch

#### Scenario: Target paths are compared
- **WHEN** the CLI checks two courses' declared targets
- **THEN** it SHALL normalize project-relative paths and treat a file path and its parent directory as overlapping
- **AND** SHALL apply platform-appropriate path comparison rules

#### Scenario: Branch or worktree isolation is selected
- **WHEN** the learner chooses an isolated branch or Git worktree after a collision warning
- **THEN** the CLI SHALL complete and verify the isolation operation before changing course progress or project files
- **AND** SHALL report an isolation failure without claiming the course started successfully
