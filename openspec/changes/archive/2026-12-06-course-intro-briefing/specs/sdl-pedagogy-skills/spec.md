# Spec Delta

## ADDED Requirements

### Requirement: First-course introduction briefing
The `/slx:start` skill SHALL show a concise course introduction before its first Socratic diagnostic when the CLI indicates that an introduction is due.

#### Scenario: Introduction is due for a new course
- **WHEN** a learner starts a course and the resolved introduction setting requests a briefing
- **THEN** `/slx:start` SHALL present an approximately 8–12-line welcome before asking its first diagnostic question
- **AND** SHALL summarize the course goal and list the modules in its learning path
- **AND** SHALL explain that the mentor uses questions and progressive hints instead of writing the full solution upfront
- **AND** SHALL include a quick guide to `/slx:explain`, `/slx:verify`, and `speclearn skip <module>`
- **AND** SHALL include one short tip that `course_intro: "never"` in `.speclearn/config.json` disables future introductions

#### Scenario: Learner resumes a course
- **WHEN** the learner resumes a course whose introduction has already been presented
- **THEN** `/slx:start` SHALL skip the briefing and continue directly to the active module session

#### Scenario: Introduction is explicitly overridden
- **WHEN** the learner invokes `/slx:start` with `--intro` or `--no-intro`
- **THEN** the skill SHALL pass the override to the CLI and follow the CLI's resolved show-or-skip decision
