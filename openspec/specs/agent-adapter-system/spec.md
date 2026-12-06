# agent-adapter-system Specification

## Purpose
The agent adapter system generates native slash-command and guardrail integrations for supported coding-agent harnesses through a contributor-extensible interface.

## Requirements

### Requirement: Extensible adapter interface
The system SHALL expose a clean `AgentAdapter` interface that contributors can implement to add a new coding-agent harness.

#### Scenario: Built-in adapter is registered
- **WHEN** initialization selects a built-in agent
- **THEN** the adapter registry SHALL invoke the corresponding adapter implementation

#### Scenario: Community adapter is implemented
- **WHEN** a contributor implements the public adapter interface
- **THEN** the adapter SHALL be able to declare its identifier and write native command and guardrail outputs without modifying the core parser or state manager

### Requirement: Core slash commands
Every built-in adapter SHALL generate complete `propose`, `start`, `explain`, and `verify` slash-command experiences under the `/slx` namespace using plain, approachable language that sounds like a pragmatic senior teammate rather than an academic textbook.

#### Scenario: Claude Code commands are generated
- **WHEN** Claude Code is selected
- **THEN** the adapter SHALL write `.claude/commands/slx/propose.md`, `start.md`, `explain.md`, and `verify.md`
- **AND** SHALL include language mirroring, sandbox and workspace delivery modes, mode announcement and session overrides, Socratic mentor rules, scratchpad isolation, and tamper-proof test verification instructions using plain developer language

#### Scenario: GitHub Copilot commands are generated
- **WHEN** GitHub Copilot is selected
- **THEN** the adapter SHALL write `.github/prompts/slx-propose.prompt.md`, `slx-start.prompt.md`, `slx-explain.prompt.md`, and `slx-verify.prompt.md`
- **AND** SHALL include the same complete SDL behavior, mode announcement, and managed guardrails using plain developer language

#### Scenario: Antigravity commands are generated
- **WHEN** Antigravity is selected
- **THEN** the adapter SHALL write native `/slx:*` command representations under `.gemini/commands/`
- **AND** SHALL write managed guardrails to `ANTIGRAVITY.md`
- **AND** SHALL include the complete SDL workflow, mode announcement, session overrides, and language mirroring rules using plain developer language

#### Scenario: Cursor rules are generated
- **WHEN** Cursor is selected
- **THEN** the adapter SHALL write `.cursor/rules/speclearn.mdc` containing the complete `/slx` command behavior, mode announcement, session overrides, and system guardrails using plain developer language

#### Scenario: Generic agent skills are generated
- **WHEN** Generic Agent is selected
- **THEN** the adapter SHALL write standalone skills with YAML frontmatter under `.agents/skills/slx-propose/SKILL.md`, `.agents/skills/slx-start/SKILL.md`, `.agents/skills/slx-explain/SKILL.md`, and `.agents/skills/slx-verify/SKILL.md`
- **AND** SHALL write managed system guardrails to `AGENTS.md` using plain developer language

#### Scenario: Scannable template length contract
- **WHEN** any adapter emits `/slx:*` command prompt templates
- **THEN** each template SHALL maintain a concise, scannable length between approximately 35 and 50 lines that provides clear operational guardrails without bureaucratic verbosity

### Requirement: Managed guardrails
Adapter output SHALL include system guardrails that prohibit LLM API calls inside the CLI binary, enforce scratchpad isolation, and require deterministic verification behavior.

#### Scenario: Generated adapter files are inspected
- **WHEN** an adapter writes command or instruction files
- **THEN** the output SHALL explain the `/slx:propose`, `/slx:start`, `/slx:explain`, and `/slx:verify` behavior and SHALL direct verification through the SpecLearn verifier

#### Scenario: Managed section is updated
- **WHEN** initialization or adapter regeneration runs again
- **THEN** the adapter SHALL replace only its managed marker-bounded section and SHALL preserve user-authored content outside that section

#### Scenario: Scratchpad isolation is enforced
- **WHEN** an adapter generates command or guardrail files
- **THEN** the instructions SHALL strictly confine temporary files to `.speclearn/scratchpad/` and prohibit creating temporary files in production directories

#### Scenario: Deduplicated shared guardrails
- **WHEN** adapters render managed sections and template footers
- **THEN** universal language mirroring and framework guardrails SHALL be deduplicated and shared cleanly across templates and managed sections

### Requirement: Consistent mentor tone across adapters
All adapter-generated prompt files SHALL use the same terminology and voice so the agent sounds consistent regardless of which coding tool the student uses.

#### Scenario: Terminology is consistent across adapters
- **WHEN** the same SLX command template is applied to different adapters
- **THEN** every adapter output SHALL use `Socratic mentor rules` instead of `pedagogical harness`, `learning path` instead of `progress graph`, `business rules and edge cases` instead of `system invariants`, and `tamper-proof test verification` instead of `SHA-256 integrity` in user-facing strings

#### Scenario: Framework terms are preserved
- **WHEN** any adapter generates command files
- **THEN** `Spec-Driven Learning (SDL)` and `COURSE-SPEC` SHALL appear unchanged as immutable framework terms

### Requirement: Progress-state and explicit-skip guardrails
Every built-in adapter SHALL generate shared guardrails that prohibit coding agents from directly reading or writing `.speclearn/state/` and restrict module progress changes to the supported CLI.

#### Scenario: Adapter instructions are generated
- **WHEN** an adapter generates `/slx:*` skills or managed guardrails
- **THEN** its output SHALL prohibit direct reads and writes under `.speclearn/state/`
- **AND** SHALL direct module completion and verification-evidence changes through `speclearn verify`
- **AND** SHALL direct skip transitions through `speclearn skip`
- **AND** MAY direct workspace and course setup through `speclearn init` and `speclearn start`

#### Scenario: Learner requests a skip through an adapter
- **WHEN** a learner explicitly asks an agent to skip one or more modules
- **THEN** the generated instructions SHALL require confirmation for each requested module before running `speclearn skip`
- **AND** SHALL explain that each module will be recorded as skipped, not verified or completed

#### Scenario: Guardrails reach every built-in harness
- **WHEN** Claude Code, GitHub Copilot, Cursor, Antigravity, or Generic Agent output is generated
- **THEN** state-access and skip-confirmation guardrails SHALL appear in the generated `/slx:start` guidance and managed or consolidated instructions

### Requirement: Initial test check and code-output guardrails across adapters
Every built-in adapter SHALL generate consistent initial test-check guidance and strict code-output instructions in its `/slx:*` experiences and managed guidance.

#### Scenario: Initial test check guidance is generated
- **WHEN** an adapter generates `/slx:propose` or `/slx:start` guidance
- **THEN** the output SHALL require `speclearn verify <module> --baseline` before implementation and explain that it confirms module tests fail before implementation begins
- **AND** SHALL tell the learner to strengthen assertions when tests already pass before code is written

#### Scenario: Code-output limits are generated
- **WHEN** an adapter generates `/slx:start` or `/slx:explain` guidance
- **THEN** the output SHALL prohibit complete module solutions and full production files
- **AND** SHALL limit active-module code output to eight lines per response or interface/type signatures
- **AND** SHALL confine walkthrough examples to `.speclearn/scratchpad/`

#### Scenario: All built-in adapters receive the same guardrails
- **WHEN** Claude Code, GitHub Copilot, Cursor, Antigravity, or Generic Agent output is generated
- **THEN** the initial test-check and code-output guardrails SHALL appear in generated skills or consolidated adapter rules

### Requirement: Course introduction guidance across adapters
Every built-in adapter SHALL generate `/slx:start` guidance that follows the resolved course introduction decision.

#### Scenario: Adapter generates start guidance
- **WHEN** an adapter generates its `/slx:start` experience
- **THEN** the output SHALL describe the concise course briefing, its required content, and when to skip it
- **AND** SHALL explain how `--intro` and `--no-intro` override the saved preference for one start

#### Scenario: All built-in adapters are generated
- **WHEN** Claude Code, GitHub Copilot, Cursor, Antigravity, or Generic Agent output is generated
- **THEN** each adapter's `/slx:start` experience SHALL include the same course introduction behavior and configuration guidance

### Requirement: Recap skill generation across adapters
Every built-in adapter SHALL generate `/slx:recap` guidance and recap behavior in its native command experience.

#### Scenario: Claude Code adapter is generated
- **WHEN** initialization generates the Claude Code adapter
- **THEN** it SHALL create a native `/slx:recap` command alongside the existing `/slx:*` commands
- **AND** SHALL include the recap workflow and automatic post-verification behavior in `/slx:verify`

#### Scenario: GitHub Copilot adapter is generated
- **WHEN** initialization generates the GitHub Copilot adapter
- **THEN** it SHALL create a native `/slx:recap` prompt alongside the existing `/slx:*` prompts
- **AND** SHALL include the recap workflow and automatic post-verification behavior in `/slx:verify`

#### Scenario: Cursor adapter is generated
- **WHEN** initialization generates the Cursor adapter
- **THEN** its consolidated rules SHALL include `/slx:recap` and automatic post-verification behavior

#### Scenario: Antigravity adapter is generated
- **WHEN** initialization generates the Antigravity adapter
- **THEN** it SHALL create a native `/slx:recap` command and include recap guidance in its managed instructions

#### Scenario: Generic Agent adapter is generated
- **WHEN** initialization generates the Generic Agent adapter
- **THEN** it SHALL create a standalone `/slx:recap` skill alongside the existing `/slx:*` skills
- **AND** SHALL include the recap workflow and automatic post-verification behavior in `/slx:verify`

#### Scenario: Recap guidance is generated for any adapter
- **WHEN** an adapter emits recap instructions
- **THEN** those instructions SHALL require evidence from the relevant code and tests
- **AND** SHALL prohibit direct reads or writes under `.speclearn/state/`
- **AND** SHALL direct the mentor to use the supported CLI for course and module progress
- **AND** SHALL describe `auto_recap` as enabled by default and `/slx:recap` as available manually

### Requirement: COURSE-SPEC lint guidance across adapters
Every built-in adapter SHALL include the same automatic COURSE-SPEC lint step in its `/slx:propose` experience.

#### Scenario: Claude Code propose command is generated
- **WHEN** initialization generates the Claude Code adapter
- **THEN** its `/slx:propose` command SHALL lint the exact generated course file after schema validation

#### Scenario: GitHub Copilot propose prompt is generated
- **WHEN** initialization generates the GitHub Copilot adapter
- **THEN** its `/slx:propose` prompt SHALL lint the exact generated course file after schema validation

#### Scenario: Cursor rules are generated
- **WHEN** initialization generates the Cursor adapter
- **THEN** its `/slx:propose` guidance SHALL lint the exact generated course file after schema validation

#### Scenario: Antigravity commands are generated
- **WHEN** initialization generates the Antigravity adapter
- **THEN** its `/slx:propose` command SHALL lint the exact generated course file after schema validation

#### Scenario: Generic Agent skills are generated
- **WHEN** initialization generates the Generic Agent adapter
- **THEN** its `/slx:propose` skill SHALL lint the exact generated course file after schema validation

#### Scenario: Propose guidance reports lint outcomes
- **WHEN** any generated `/slx:propose` experience runs lint
- **THEN** it SHALL resolve errors and rerun lint before declaring the course ready
- **AND** SHALL report remaining warnings without claiming that static lint proves test quality
- **AND** SHALL not run `--check-tests` unless the learner explicitly requests the live test check

### Requirement: Course-aware status and progress guidance across adapters
Every built-in adapter SHALL generate `/slx:status` and course-selection guidance for starting, checking, and verifying concurrent courses.

#### Scenario: Claude Code commands are generated
- **WHEN** initialization generates the Claude Code adapter
- **THEN** it SHALL create `.claude/commands/slx/status.md`
- **AND** SHALL update `/slx:start` and `/slx:verify` to pass or resolve a course ID

#### Scenario: GitHub Copilot prompts are generated
- **WHEN** initialization generates the GitHub Copilot adapter
- **THEN** it SHALL create `.github/prompts/slx-status.prompt.md`
- **AND** SHALL update `/slx:start` and `/slx:verify` to pass or resolve a course ID

#### Scenario: Antigravity commands are generated
- **WHEN** initialization generates the Antigravity adapter
- **THEN** it SHALL create `.gemini/commands/slx-status.md`
- **AND** SHALL update `/slx:start` and `/slx:verify` to pass or resolve a course ID

#### Scenario: Cursor rules are generated
- **WHEN** initialization generates the Cursor adapter
- **THEN** its consolidated rules SHALL include `/slx:status` and course-aware start and verification guidance

#### Scenario: Generic Agent skills are generated
- **WHEN** initialization generates the Generic Agent adapter
- **THEN** it SHALL create `.agents/skills/slx-status/SKILL.md`
- **AND** SHALL update `/slx:start` and `/slx:verify` to pass or resolve a course ID

#### Scenario: Status guidance handles course selection
- **WHEN** an adapter's `/slx:status`, `/slx:start`, or `/slx:verify` guidance needs course progress
- **THEN** it SHALL use the supported CLI to select or list courses and pass the selected course ID to progress commands
- **AND** SHALL never read or write `.speclearn/state/` directly

#### Scenario: A workspace collision is reported
- **WHEN** the CLI reports a collision risk while a learner starts a course
- **THEN** the mentor SHALL explain the conflicting course or target paths and present the available current-branch or isolated branch/worktree choice
- **AND** SHALL wait for the learner's choice before continuing
