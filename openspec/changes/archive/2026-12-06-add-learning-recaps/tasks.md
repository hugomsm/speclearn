# Tasks

## 1. Recap Configuration and Workspace Setup

- [x] 1.1 Add validated `auto_recap` and `track_notes` settings with defaults that preserve existing configuration; verify config tests cover defaults, explicit values, invalid values, and unrelated-key preservation.
- [x] 1.2 Synchronize the managed `.speclearn/notes/` Git ignore entry when `track_notes` changes; verify initialization tests cover both settings, repeated runs, and preservation of unrelated user ignore rules.
- [x] 1.3 Document recap settings, their defaults, and the `speclearn config set` commands in `README.md`; verify the documented values and behavior match the CLI.

## 2. Course Notes Command

- [x] 2.1 Implement `speclearn notes [course-id]` to print the selected course's Markdown notes to standard output; verify CLI tests cover active-course selection, explicit course selection, missing notes, and missing active course.
- [x] 2.2 Document `speclearn notes` and shell-redirection export usage in `README.md`; verify the documented command matches the implemented interface.

## 3. Recap Skills and Adapter Output

- [x] 3.1 Add shared `/slx:recap` and successful `/slx:verify` recap guidance, including evidence-based content, stable per-module upserts, configuration behavior, and the `.speclearn/state/` access restriction; verify template tests cover manual recap and enabled, disabled, and failed-verification paths.
- [x] 3.2 Generate native recap skills and verify guidance for Claude Code, GitHub Copilot, Cursor, Antigravity, and Generic Agent; verify adapter tests check each output includes the recap flow and CLI-only progress access.

## 4. Integration Validation

- [x] 4.1 Run the full test suite, type check, lint, and strict OpenSpec validation for `add-learning-recaps`; verify all commands pass and every required planning artifact is recognized as complete.
