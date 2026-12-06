# Proposal

## Why

Progress currently stores one active course and one module list, so starting another course replaces the first course's context. On the same Git branch, courses that edit the same files can also interfere with each other, while isolated practice should be able to proceed side by side without forcing extra branches.

## What Changes

- Store course progress independently under `courses.<course_id>`, validate each course's module checksums separately, and provide a compatibility path for existing single-course progress files.
- Resolve a course explicitly for status, start, verification, and skips; infer it only when one course is available, otherwise prompt interactively or list choices and require selection in non-interactive use.
- Keep sandbox course files, generated exercises, test harnesses, scratch work, and temporary artifacts under `.speclearn/sandbox/<course-id>/` by default so sandbox courses can share a Git branch safely.
- Detect other in-progress courses on the current branch and compare normalized target paths before changing files. Let isolated, non-conflicting sandbox courses proceed without a warning; warn before workspace or chaos-mode work, and offer the current branch only when target areas do not overlap or an isolated branch/worktree.
- Add `chaos` as a supported delivery mode because the current COURSE-SPEC and CLI only support `sandbox` and `workspace`; treat it as in-place work for collision checks.
- Add course-aware `/slx:status` guidance and update `/slx:start`, `/slx:verify`, and shared Socratic rules across every built-in adapter. The current adapters do not generate `/slx:status`, so this change adds it.
- Add focused coverage for simultaneous course state, per-course sandbox paths, legacy-state compatibility, and overlapping workspace/chaos targets.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `learning-progress-state`: Store and select independent course progress without a single active-course pointer, preserve course-specific checksums, and read/migrate legacy state safely.
- `learning-sandbox-isolation`: Scope sandbox files per course and detect conflicts, with optional branch or worktree isolation.
- `course-spec-format`: Support the requested `chaos` delivery mode alongside existing modes.
- `cli-entrypoint`: Add course selection to status/start/verify/skip and define safe ambiguity behavior.
- `deterministic-module-verification`: Resolve the selected course independently for verification and course-wide audits.
- `agent-adapter-system`: Generate `/slx:status` and course-aware progress, verification, and collision guidance in each adapter.
- `sdl-pedagogy-skills`: Teach learners and agents to select courses, check for collisions, and use per-course sandbox paths.

## Impact

- **State and sandbox code:** `src/state/progress.ts`, `src/sandbox/start.ts`, `src/sandbox/sandbox.ts`, `src/sandbox/skip.ts`, and `src/commands/verify.ts`.
- **CLI and course format:** `src/cli.ts`, COURSE-SPEC mode validation/schema generation, and current-branch collision/isolation handling.
- **Agent guidance:** Shared `/slx:*` templates and native command generation for Claude Code, GitHub Copilot, Cursor, Antigravity, and Generic Agent.
- **Tests and docs:** Progress, start, skip, verification, CLI, adapter, and sandbox tests, plus README updates for course selection and isolation behavior.
- **Compatibility:** Existing flat single-course state remains readable; migration preserves valid evidence while binding new checksums to their course and never blesses missing or mismatched entries.
- **Dependencies:** No new runtime dependency is expected; Git branch/worktree operations use the existing Git CLI integration.
