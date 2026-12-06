# Proposal

## Why

Progress entries can currently be edited without detection, and the existing skip path records a mastery skip as a separate legacy status without an audit reason. Coding-agent instructions also do not consistently prevent direct access to progress state. This change makes progress trustworthy, makes intentional bypasses explicit, and gives learners a way to re-check completed work.

## What Changes

- Add a deterministic `state_checksum` to each module entry and fail closed on mismatches or legacy entries without a checksum; require re-verification or an explicit skip before that module is trusted again.
- Add `speclearn skip <module> [--reason <text>]`, recording a distinct `skipped` state, timestamp, optional reason, and valid checksum without claiming verification or completion.
- Add `speclearn verify --all` to audit completed modules in the active course by re-running their tests and checking locked test-file hashes. Failed checks invalidate completion and are shown separately from skipped modules.
- Fold initial test-file snapshotting into `speclearn verify`, removing the need for a separate state-writing lock command.
- Update `/slx:start` and shared Socratic mentor rules across supported agent adapters to prohibit direct reads or writes of `.speclearn/state/`, require an explicit learner request and confirmation before skipping, and use only `speclearn verify` or `speclearn skip` for module-status and evidence transitions. CLI setup through `init` and `start` remains allowed.
- Preserve compatibility with existing progress files by treating entries without checksums as requiring re-verification or an explicit skip.
- Add focused tests and update user-facing command guidance.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `learning-progress-state`: checksum-validated module state, invalidation of untrusted entries, and explicit audited skip records.
- `anti-tampering-verification`: detect edited or legacy progress entries and invalidate completion when an integrity audit fails.
- `deterministic-module-verification`: support re-verification of all completed modules in the active course.
- `cli-entrypoint`: expose audited skip options and `verify --all` with clear status reporting.
- `sdl-pedagogy-skills`: prohibit direct state-file access and require learner-directed, confirmed skips.
- `agent-adapter-system`: propagate those skill and guardrail changes to all built-in adapters.

## Impact

Expected implementation areas include `src/state/progress.ts`, `src/commands/verify.ts`, `src/cli.ts`, `src/sandbox/skip.ts`, `src/sandbox/start.ts`, and `src/adapters/templates.ts`, with focused updates to their tests and README command guidance. No dependency changes are expected. Audit failures will invalidate the affected completion so it cannot continue unlocking prerequisite-gated modules.
