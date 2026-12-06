# Design

## Context

See `proposal.md` for motivation and the delta specs for observable behavior. The CLI owns deterministic progress and configuration, while `/slx:*` skills are rendered through shared templates for several agent adapters. The CLI must remain free of LLM calls, and agents must continue to avoid direct access to `.speclearn/state/`.

## Goals / Non-Goals

**Goals:**
- Keep recap writing in the mentor workflow, grounded in the selected module's actual source and tests.
- Keep note display and preference management deterministic in the CLI.
- Make repeated recaps update one module entry while preserving other course entries.
- Keep notes ignored by default and let learners explicitly opt into Git tracking.

**Non-Goals:**
- Generate recap prose inside the CLI or call an LLM from the CLI.
- Change progress-state formats or grant skills direct access to progress files.
- Add note synchronization, cloud storage, or a new external dependency.

## Decisions

### Separate recap authoring from deterministic CLI operations

The agent identifies the current course and module through `speclearn status`, reviews the corresponding code and tests, and writes the note. The CLI handles settings and prints existing notes, but does not synthesize recap text. This keeps the CLI deterministic and preserves the state-access guardrail.

**Alternative considered:** Have the CLI create recap entries. This would require an LLM integration or reduce recaps to mechanical test output, so it conflicts with the architecture and the requested reflection on design decisions.

### Use one course file with stable module headings

Store notes in `.speclearn/notes/<course-id>.md`. Use one stable heading per module ID and consistent labeled sections for the core problem and concept, implementation decisions, and pitfalls or edge cases. A repeated recap replaces that module's section and leaves the other module sections intact. Automatic entries target six to ten concise lines.

**Alternative considered:** One file per module. A course-indexed file is easier to view with one CLI command and keeps the learner's course notes together.

### Make note display read-only and stream Markdown

`speclearn notes [course-id]` resolves the active course when no ID is supplied and writes the existing Markdown note to standard output. This supports both terminal reading and shell redirection without a separate export format or output-file option.

**Alternative considered:** Add a separate export command or output-path flag. Standard output already provides a simple export path and avoids another interface.

### Keep configuration additive and explicit

Initialize `auto_recap: true` and `track_notes: false` only when settings are absent. Validate both as booleans, preserve unrelated JSON keys, and expose explicit `speclearn config set` values. Synchronize only SpecLearn-managed `.speclearn/notes/` ignore entries when the tracking preference changes; leave user-authored rules alone.

**Alternative considered:** Require learners to rerun `speclearn init` after changing the preference. Immediate synchronization makes the setting's effect clear and avoids stale managed ignore behavior.

### Reuse shared templates across adapters

Define recap guidance in the shared skill templates and include `/slx:recap` in each adapter's native output. The verify workflow checks the `auto_recap` preference after exit code 0; when enabled or absent, it writes the brief recap, and when disabled, it offers the manual skill instead.

**Alternative considered:** Duplicate adapter-specific recap instructions. Shared guidance reduces behavioral drift and follows the existing adapter architecture.

## Risks / Trade-offs

- [Recaps could state unsupported decisions or pitfalls] → Require review of actual code and tests, and omit claims without evidence.
- [Tracked notes may include repository-specific implementation details] → Keep notes ignored by default and make tracking an explicit opt-in.
- [An existing user ignore rule may still exclude notes after opting in] → Remove only the managed SpecLearn rule and preserve user-authored rules; report the resulting tracking behavior clearly.
- [Long recaps can consume context and become hard to scan] → Keep automatic recaps to six to ten lines and use the same labeled structure for manual entries.

## Migration Plan

Add the recap settings to new and existing configuration files without replacing user values. Add the managed note ignore rule according to `track_notes`, leaving existing progress and course data untouched. No migration of existing progress files is required. Rollback can remove the recap command, templates, settings, and managed ignore entry while leaving generated notes as ordinary user files.
