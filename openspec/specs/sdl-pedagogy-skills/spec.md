# sdl-pedagogy-skills Specification

## Purpose
The core SDL skills define consistent multilingual, Socratic, course-authoring, and skill behavior across all supported coding-agent harnesses.

## Requirements

### Requirement: Universal language mirroring
Every core skill template SHALL instruct the agent to conduct mentoring in the language used by the student or active COURSE-SPEC while keeping framework internals and schema keys in English.

#### Scenario: Student prompt uses Portuguese
- **WHEN** the student prompt or active course content establishes Portuguese as the learning language
- **THEN** the agent SHALL use Portuguese for explanations, questions, feedback, and code reviews
- **AND** SHALL keep framework identifiers and schema keys English

#### Scenario: Course language differs from interface language
- **WHEN** the active COURSE-SPEC specifies a locale or uses non-English pedagogical content
- **THEN** the agent SHALL mirror that active course language unless the student explicitly selects another language

### Requirement: Propose skill workflow
The `/slx:propose` skill SHALL inspect the repository, ask no more than three calibration questions, generate a COURSE-SPEC in the selected format, and validate and lint the exact output file.

#### Scenario: Repository author proposes a course
- **WHEN** the agent receives `/slx:propose`
- **THEN** it SHALL inspect the repository stack, structure, and configured MCP resources
- **AND** SHALL ask no more than three concise questions for missing target level, learning outcome, delivery mode (`sandbox` vs `workspace` if not specified via flag or prompt), or Markdown versus YAML preference
- **AND** SHALL not invent repository resources, test files, or verification commands

#### Scenario: Course spec is generated
- **WHEN** repository context and calibration answers are available
- **THEN** the agent SHALL generate `.speclearn/specs/<id>.course.md` or `.speclearn/specs/<id>.course.yaml`, using a kebab-case course ID as the filename
- **AND** SHALL separate universal concepts from architecture-specific context
- **AND** SHALL include all required COURSE-SPEC metadata, at least one valid module, and a non-empty tutor guidance section for Markdown courses

#### Scenario: Generated spec is validated
- **WHEN** the course file has been generated
- **THEN** the skill SHALL run `npx speclearn validate <path>` or its equivalent package invocation
- **AND** SHALL fix reported issues and rerun validation before declaring the proposal ready
- **AND** SHALL report validation failures or an unavailable validator instead of claiming success

#### Scenario: Generated spec is linted
- **WHEN** the course file has passed COURSE-SPEC validation
- **THEN** the skill SHALL run `npx speclearn lint <path>` or its equivalent package invocation on that exact file
- **AND** SHALL resolve lint errors and rerun lint before declaring the proposal ready
- **AND** SHALL review and report any remaining warnings without claiming that static checks prove test quality
- **AND** SHALL not use `--check-tests` unless the learner explicitly requests the live test check

#### Scenario: Existing course path is selected
- **WHEN** the generated course ID maps to an existing output file
- **THEN** the skill SHALL ask whether to update that course or choose another ID before writing

#### Scenario: Workspace delivery mode is proposed via flag or intent
- **WHEN** `/slx:propose` receives `--workspace` or detects feature-delivery intent from prompt context or existing architecture decisions
- **THEN** the skill SHALL generate a `mode: workspace` COURSE-SPEC mapping module work directly to real repository `target_files`

### Requirement: Start skill Socratic loop
The `/slx:start` skill SHALL guide learning through measurement, planning, scaffolded teaching stages, and disciplined Socratic pacing.

#### Scenario: Diagnostic measurement begins
- **WHEN** the student starts a module
- **THEN** the skill SHALL present a three-minute diagnostic challenge
- **AND** SHALL recommend `npx speclearn skip <module>` only when mastery is demonstrated

#### Scenario: Tailored path is planned
- **WHEN** a module is measured
- **THEN** the skill SHALL display the remaining prerequisite-aware learning path

#### Scenario: Teaching begins
- **WHEN** the student is ready to learn
- **THEN** the skill SHALL connect universal concepts to architecture context
- **AND** SHALL use MCP or repository documentation only when configured

#### Scenario: Exercise is scaffolded
- **WHEN** the skill prepares a lab exercise
- **THEN** it SHALL insert `# TODO(speclearn)` markers and failing tests instead of full solution code
- **AND** SHALL withhold complete solution code until the verification checkpoint is reached

#### Scenario: Delivery mode announcement and session override
- **WHEN** the student starts a module in `/slx:start`
- **THEN** the skill SHALL announce the course's configured delivery mode (`sandbox` or `workspace`) before scaffolding
- **AND** SHALL offer the student a quick confirmation or option to switch modes for their session
- **AND** SHALL persist any session mode override in local progress state without modifying the COURSE-SPEC file

#### Scenario: Workspace mode guides edits in target files
- **WHEN** a student begins a module in a `mode: workspace` course or active workspace session
- **THEN** the skill SHALL guide edits directly within declared `target_files` without full implementation spoilers and SHALL keep git diffs PR-ready

#### Scenario: Socratic pacing and turn-taking
- **WHEN** the agent guides a learner through a module
- **THEN** it SHALL ask only one focused question at a time and SHALL wait for the learner's response before providing additional hints or scaffolding

#### Scenario: Gradual hint escalation
- **WHEN** the learner asks for assistance or appears stuck
- **THEN** the agent SHALL escalate hints gradually in small tiers (conceptual question → architectural pointer → partial scaffold) rather than revealing complete code

#### Scenario: Direct code generation request refused
- **WHEN** the learner requests full solution code or asks the agent to implement the module
- **THEN** the agent SHALL refuse the direct solution request and SHALL redirect the learner to active TODO markers, business rules and edge cases, or test diagnostics

### Requirement: Explain skill workflow
The `/slx:explain [concept]` skill SHALL pause the project lab and teach a concept in an isolated scratchpad before returning, limiting code examples to eight lines.

#### Scenario: Scratchpad example is requested
- **WHEN** the student invokes `/slx:explain` with a concept
- **THEN** the skill SHALL create a minimal runnable example under `.speclearn/scratchpad/`
- **AND** SHALL keep the main lab unchanged
- **AND** SHALL never write temporary or scratchpad files inside production folders or target files

#### Scenario: Micro-example Socratic iteration
- **WHEN** explaining a concept
- **THEN** the skill SHALL demonstrate the idea using short, interactive code examples of no more than eight lines instead of long lecture text
- **AND** SHALL pose a check-for-understanding question before concluding the explanation

#### Scenario: Scratchpad concept is understood
- **WHEN** the isolated example is understood and the understanding check is confirmed
- **THEN** the skill SHALL summarize the concept and return smoothly to the main lab context

### Requirement: Verify skill boundary
The `/slx:verify` skill SHALL invoke deterministic verification and SHALL provide Socratic feedback based on process results.

#### Scenario: Verification succeeds
- **WHEN** `npx speclearn verify [module-id]` exits successfully and tamper-proof test verification passes
- **THEN** the agent SHALL review the git diff against the module's rubric checks
- **AND** SHALL ask one final conceptual consolidation question
- **AND** SHALL display the updated learning path

#### Scenario: Verification is inconclusive
- **WHEN** tests fail or tamper-proof test verification cannot be confirmed
- **THEN** the skill SHALL not mark the module completed

#### Scenario: Verification fails
- **WHEN** `npx speclearn verify [module-id]` exits with a non-zero status
- **THEN** the agent SHALL analyze stdout and stderr and SHALL ask exactly one guiding diagnostic Socratic question
- **AND** SHALL strictly refuse to patch the student's code or mark the module completed

#### Scenario: Integrity verification fails
- **WHEN** a test file is deleted, empty, or differs from its locked hash
- **THEN** the agent SHALL explain that the test files appear to have been changed and SHALL request restoration or re-locking through explicit project-authorized action

#### Scenario: Regression command execution in workspace mode
- **WHEN** a module defines `regression_command` and targeted feature tests pass with tamper-proof verification
- **THEN** verification SHALL run the regression command before marking the module completed
- **AND** SHALL report regression failure without advancing the learning path if the regression command fails

### Requirement: Progress-state access and learner-directed skips
Every `/slx:*` skill SHALL prohibit direct reads or writes of `.speclearn/state/` and restrict module progress changes to the supported CLI.

#### Scenario: Skill needs progress information
- **WHEN** an agent skill needs to inspect or change learning progress
- **THEN** it SHALL use the supported SpecLearn CLI and SHALL NOT read or write files under `.speclearn/state/` directly
- **AND** it MAY use `speclearn init` or `speclearn start` for workspace and course setup

#### Scenario: Learner explicitly asks to skip modules
- **WHEN** the learner explicitly asks to skip one or more modules
- **THEN** the agent SHALL confirm the requested modules before running `speclearn skip` for each one
- **AND** SHALL explain that each module will be recorded as `skipped`, not verified or completed

#### Scenario: Learner has not asked to skip
- **WHEN** the learner has not explicitly asked to skip a module
- **THEN** the agent SHALL NOT initiate a skip, even if a diagnostic suggests mastery

### Requirement: Course-wide audit skill guidance
The `/slx:verify` skill SHALL offer the course-wide audit command when the learner requests re-verification of completed work.

#### Scenario: Learner requests an audit
- **WHEN** the learner requests an audit or re-verification of all completed modules
- **THEN** the agent SHALL run `speclearn verify --all` and explain the reported completed, skipped, and invalidated outcomes without editing progress state directly

### Requirement: Initial Failing Test Check before implementation
The `/slx:start` skill SHALL confirm that a newly started module's feature tests fail before guiding implementation.

#### Scenario: Module tests are checked before implementation
- **WHEN** a learner begins a module before implementation
- **THEN** `/slx:start` SHALL run `speclearn verify <module> --baseline` and SHALL not guide implementation until the CLI confirms the tests fail before implementation begins

#### Scenario: Tests already pass before implementation
- **WHEN** the module's feature tests pass before any implementation code is written
- **THEN** the agent SHALL tell the learner to strengthen test assertions before starting
- **AND** SHALL guide the learner to strengthen assertions against the module's business rules and edge cases during course or module scaffolding
- **AND** SHALL rerun the check before permitting implementation

#### Scenario: Workspace check is isolated
- **WHEN** a module runs in workspace mode with existing regression tests
- **THEN** the agent SHALL scope the check to the module's feature-test command or cases and SHALL not use unrelated passing regression tests as evidence

### Requirement: Strict Socratic code-output boundary
Every core skill SHALL keep learner-authored module implementation under the learner's control and limit agent-authored code output during an active module to eight lines per response or interface/type signatures.

#### Scenario: Learner requests a complete implementation
- **WHEN** the learner asks the agent to write a complete module solution or full production file
- **THEN** the agent SHALL decline, offer a progressive hint or a short scratchpad example, and SHALL not output the implementation

#### Scenario: Learner already knows the module
- **WHEN** the learner says they already master the topic and explicitly asks to move on
- **THEN** the agent MAY remind them that they can request `speclearn skip <module>` and SHALL follow the explicit confirmation rules for skipping

### Requirement: First-course introduction briefing
The `/slx:start` skill SHALL show a concise course introduction before its first Socratic diagnostic when the CLI indicates that an introduction is due.

#### Scenario: Introduction is due for a new course
- **WHEN** a learner starts a course and the resolved introduction setting requests a briefing
- **THEN** `/slx:start` SHALL present an approximately 8–12-line welcome before asking its first diagnostic question
- **AND** SHALL summarize the course goal and list every module in its learning path
- **AND** SHALL explain that the mentor uses questions and progressive hints instead of writing the full solution upfront
- **AND** SHALL include a quick guide to `/slx:explain`, `/slx:verify`, and `speclearn skip <module>`
- **AND** SHALL include one short tip that `course_intro: "never"` in `.speclearn/config.json` disables future introductions

#### Scenario: Learner resumes a course
- **WHEN** the learner resumes a course whose introduction has already been presented
- **THEN** `/slx:start` SHALL skip the briefing and continue directly to the active module session

#### Scenario: Introduction is explicitly overridden
- **WHEN** the learner invokes `/slx:start` with `--intro` or `--no-intro`
- **THEN** the skill SHALL pass the override to the CLI and follow the CLI's resolved show-or-skip decision

### Requirement: Recap skill workflow
The `/slx:recap` skill SHALL create a concise, evidence-based learning note for an active or completed module.

#### Scenario: Learner requests a recap
- **WHEN** the learner invokes `/slx:recap`
- **THEN** the mentor SHALL use `speclearn status` to identify the relevant course and active or completed module
- **AND** SHALL inspect the relevant code and tests before writing the recap
- **AND** SHALL create or update that module's entry in `.speclearn/notes/<course-id>.md`
- **AND** SHALL cover the core problem and concept, implementation decisions, and pitfalls or edge cases avoided

#### Scenario: Progress context is unavailable
- **WHEN** the mentor cannot determine a course or module from supported CLI output
- **THEN** it SHALL ask the learner to select the course or module before writing a note

#### Scenario: Recap evidence is incomplete
- **WHEN** the relevant implementation or tests do not support a requested recap detail
- **THEN** the mentor SHALL identify the missing evidence and SHALL not fabricate decisions or pitfalls

### Requirement: Post-verification recap guidance
The `/slx:verify` skill SHALL follow the `auto_recap` preference after successful module verification.

#### Scenario: Automatic recap is enabled after verification
- **WHEN** `speclearn verify` exits successfully and `auto_recap` is true or unset
- **THEN** the mentor SHALL generate or update a concise six-to-ten-line recap for the verified module
- **AND** SHALL continue the normal verification feedback and learning-path update

#### Scenario: Automatic recap is disabled after verification
- **WHEN** `speclearn verify` exits successfully and `auto_recap` is false
- **THEN** the mentor SHALL not generate a recap automatically
- **AND** SHALL offer `/slx:recap` as an optional next step

#### Scenario: Verification fails
- **WHEN** `speclearn verify` exits unsuccessfully
- **THEN** the mentor SHALL not generate an automatic recap for that attempt

#### Scenario: Recap workflow needs progress state
- **WHEN** a recap skill needs course or module progress
- **THEN** it SHALL use the supported SpecLearn CLI and SHALL NOT read or write `.speclearn/state/` directly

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
