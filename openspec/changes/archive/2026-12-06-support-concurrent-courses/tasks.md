# Tasks

## 1. Course-Scoped Progress and Migration

- [x] 1.1 Model progress as `courses.<course_id>` with repository-level introduction history, course-bound module checksums, and read-compatible legacy state; verify with focused progress tests for concurrent entries, checksum isolation, and legacy migration.
- [x] 1.2 Update state rendering and recovery guidance to select a course and keep invalid entries untrusted; verify status tests distinguish per-course completion, skips, and invalidation.

## 2. Course Selection in CLI and Verification

- [x] 2.1 Add explicit course selection and single-course inference to `status`, `start`, `verify`, and `skip`, with interactive selection and non-interactive ambiguity errors; verify CLI tests cover each command and legacy single-course behavior.
- [x] 2.2 Scope initial checks, normal verification, audits, skips, prerequisite reconciliation, and test integrity to the selected course and its execution root; verify same-named modules in separate courses cannot affect each other.
- [x] 2.3 Document course selection and course-scoped progress commands in `README.md`; verify each documented example matches CLI help and accepted options.

## 3. Sandbox Isolation and Collision Safety

- [x] 3.1 Make sandbox execution roots course-specific on the current branch and support the `chaos` delivery mode; verify two courses get separate paths and COURSE-SPEC parsing accepts all delivery modes.
- [x] 3.2 Detect declared target collisions before shared-file edits and implement the current-branch versus branch/worktree choice; verify isolated sandbox, disjoint workspace/chaos, overlapping-target, and isolation-failure tests.
- [x] 3.3 Document per-course sandbox paths, collision warnings, and branch/worktree isolation in `README.md`; verify the documented behavior reflects CLI choices.

## 4. Agent Guidance and Integration

- [x] 4.1 Add `/slx:status` and update `/slx:start`, `/slx:verify`, and shared guardrails for selected course IDs and collision decisions across all built-in adapters; verify generated outputs and preservation of state-access/skip guardrails.
- [x] 4.2 Run the focused progress, sandbox, CLI, verification, and adapter test suites plus `pnpm typecheck`, `pnpm lint`, and `pnpm build`; resolve any integration failures.
