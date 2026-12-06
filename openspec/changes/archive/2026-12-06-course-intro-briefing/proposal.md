# Proposal

## Why

First-time learners currently enter a course without a concise orientation to its goals, learning path, or SpecLearn commands. Repeating a long welcome on every session wastes context, so introductions should be brief, configurable, and shown only when useful.

## What Changes

- Add a concise, approximately 8–12-line course briefing to `/slx:start` before its first Socratic diagnostic when the course is new to the learner.
- Include the course goal and module path, the Socratic mentoring approach, a quick command guide for `/slx:explain`, `/slx:verify`, and `speclearn skip <module>`, and a one-line tip for disabling future introductions.
- Skip the briefing when resuming an already-started course.
- Add `course_intro` modes `new-course` (default), `first-time`, and `never` to `.speclearn/config.json`, plus per-invocation `--intro` and `--no-intro` overrides for `speclearn start` and `/slx:start`.
- Add `speclearn config set course_intro <mode>` to change the preference without replacing other configuration.
- Track introduction history so the CLI can distinguish a new course from a resumed course and support the repository-wide `first-time` mode.
- Update `/slx:start` templates and generated guidance across all built-in agent adapters, with focused tests for configuration resolution, first-start detection, and adapter output.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `sdl-pedagogy-skills`: introduce learners to a course once when appropriate, then skip the briefing on resumes.
- `project-bootstrap`: create and preserve `.speclearn/config.json` with the default course-introduction preference.
- `cli-entrypoint`: support intro overrides on `start` and the `config set course_intro` command.
- `learning-progress-state`: retain course-introduction history across course switches and resumes.
- `agent-adapter-system`: include the briefing behavior in every generated `/slx:start` experience.

## Impact

Expected implementation areas include `src/adapters/templates.ts`, `src/adapters/builtins.ts`, `src/cli.ts`, `src/init/initialize.ts`, `src/sandbox/start.ts`, and `src/state/progress.ts`, with focused tests in the existing adapter, SDL, CLI, initialization, and progress suites. `.speclearn/config.yaml` remains intact; `.speclearn/config.json` will hold this user preference. README guidance and CLI help will document the modes and overrides.
