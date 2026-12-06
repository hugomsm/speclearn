# Tasks

## 1. Progress State Integrity

- [x] 1.1 Add per-module timestamps and deterministic checksums, and validate checksums when loading state; verify focused progress tests cover a valid entry, edited fields, missing legacy checksums, and non-mutating reads.
- [x] 1.2 Preserve invalidated entries through unrelated writes and ensure invalidated prerequisites cannot keep descendants unlocked; verify start/status and prerequisite tests cover invalidation without silently re-signing state.

## 2. Explicit Skip Workflow

- [x] 2.1 Update skip state transitions to record `skipped`, `skipped_at`, an optional reason, and a valid checksum; verify unit tests cover optional reasons, checksum validity, and prerequisite availability without completion evidence.
- [x] 2.2 Update the CLI skip command and its help/output for `--reason`; verify CLI tests cover the accepted invocation and distinguish skipped from completed.

## 3. Verification and Course Audit

- [x] 3.1 Move initial test-file snapshotting into module verification and remove the standalone `lock-tests` CLI command; verify tests cover first-run snapshots, modified or missing tests, and unchanged test behavior.
- [x] 3.2 Implement `verify --all` for completed modules in the active course, keeping skipped modules untouched and invalidating failures; verify tests cover passing audits, test/hash failures, regression failures, skipped modules, and non-zero aggregate exit status.
- [x] 3.3 Recompute prerequisite availability after verification invalidation and display completed, skipped, and invalidated outcomes clearly; verify focused state and CLI tests cover stale descendants and audit reporting.

## 4. Mentor Guardrails and User Guidance

- [x] 4.1 Update shared `/slx:*` templates and managed guardrails to prohibit direct `.speclearn/state/` access, restrict module transitions to `verify`/`skip` while allowing CLI `init`/`start` setup, require an explicit learner request and confirmation before skips, and guide audits through `verify --all`; verify adapter tests check generated Claude, Copilot, Cursor, Antigravity, and Generic outputs.
- [x] 4.2 Update README command guidance for explicit skips, automatic test snapshots through `verify`, and course-wide audits; verify the documented commands and status terminology match the CLI behavior.

## 5. Integration Verification

- [x] 5.1 Run the focused progress, verification, CLI, and adapter test suites plus typecheck and lint; resolve regressions and confirm OpenSpec validation reports no errors.
