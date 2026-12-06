# Tasks

## 1. Configuration and Course History

- [x] 1.1 Add validated `.speclearn/config.json` handling with `course_intro` defaulting to `new-course`; implement `speclearn config set course_intro <mode>` while preserving unrelated settings. Verify initialization/config tests cover defaults, valid modes, invalid values, and malformed JSON.
- [x] 1.2 Persist course-start history across active-course switches and support legacy progress without history. Verify progress/start tests cover first course start, a resumed course, a new course after switching, and legacy active-course inference.

## 2. CLI and Mentor Briefing

- [x] 2.1 Add mutually exclusive `--intro` and `--no-intro` options to `speclearn start`, resolve config and history, and report the decision for `/slx:start`. Verify CLI/start tests cover all three settings, both overrides, conflicting flags, and unchanged saved preferences.
- [x] 2.2 Update the shared `/slx:start` template to show the approximately 8–12-line course goal and complete module roadmap, Socratic approach, `/slx:explain`, `/slx:verify`, confirmed skip guidance, and configuration tip before the first diagnostic; follow CLI decisions without reading progress state directly. Verify SDL tests cover show/resume/override behavior and briefing content.
- [x] 2.3 Confirm Claude Code, GitHub Copilot, Cursor, Antigravity, and Generic Agent all receive the updated start template. Verify adapter-generation tests assert the briefing and override guidance across generated outputs.
- [x] 2.4 Document `course_intro` modes, the default, `speclearn config set`, start overrides, and the briefing workflow in README. Verify each documented command and setting matches CLI help and supported values.

## 3. Integration Validation

- [x] 3.1 Run focused tests with `pnpm test -- tests/init.test.ts tests/progress.test.ts tests/cli.test.ts tests/sdl.test.ts tests/adapters.test.ts tests/start.test.ts`, then run `pnpm typecheck`, `pnpm lint`, and `openspec validate "course-intro-briefing" --strict --no-interactive`; resolve failures and confirm all checks pass.
