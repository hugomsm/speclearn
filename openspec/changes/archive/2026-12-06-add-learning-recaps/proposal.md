# Proposal

## Why

Learners benefit from a compact record of what they built, why they made key implementation choices, and which edge cases mattered. Recaps should be easy to revisit without repeatedly spending mentoring time reconstructing the module's context.

## What Changes

- Add a `/slx:recap` skill that reviews the learner's module work and creates or updates a concise Markdown note organized by course and module.
- Offer automatic recap generation after successful `/slx:verify`, enabled by default and configurable with `auto_recap`.
- Add `speclearn notes [course-id]` to view a course's notes in the terminal.
- Keep generated notes out of version control by default, with a `track_notes` setting to opt into tracking.
- Generate the recap skill and post-verification guidance consistently for all supported agent adapters.
- Preserve the existing rule that agents must not read or write `.speclearn/state/` directly; skills obtain progress context through the supported CLI.

## Capabilities

### New Capabilities
- `learning-recap-notes`: Create, update, and view concise course learning notes, with optional automatic generation after successful verification.

### Modified Capabilities
- `cli-entrypoint`: Add notes viewing and recap configuration behavior.
- `project-bootstrap`: Set recap configuration defaults and manage note ignore behavior.
- `sdl-pedagogy-skills`: Add the recap workflow and successful-verification integration.
- `agent-adapter-system`: Generate `/slx:recap` and consistent recap guidance for each supported harness.

## Impact

Changes are expected in the CLI command and configuration modules, initialization and `.gitignore` management, shared and adapter-specific skill templates, and their tests. Generated Markdown notes live under `.speclearn/notes/`; existing progress state remains internal to the CLI and is not read or written directly by agents. No external service or new dependency is required.
