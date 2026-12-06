# Design

## Context

See `proposal.md` for motivation and the complete behavior scope. Current progress has a repository-wide `active_course_id`, one module array, and one sandbox record. The checksum covers module fields but not the owning course. Starting a sandbox in a Git repository currently switches to a per-course branch; directory isolation is used only when Git is unavailable. CLI verification and skip resolve only the single active course. Course mode currently accepts `sandbox` and `workspace`.

The change crosses progress persistence, command selection, course execution paths, Git safety, COURSE-SPEC parsing, and generated adapter guidance. Existing checksum and legacy-state protections must remain intact.

## Goals / Non-Goals

**Goals:**

- Keep all course state independent while retaining repository-wide introduction history.
- Make selecting a course deterministic and prevent same-named modules from crossing course boundaries.
- Use per-course sandbox directories on the current branch by default, with explicit isolation when in-place work could collide.
- Preserve existing behavior for valid single-course workspaces through transparent state migration and inference.

**Non-Goals:**

- Automatically merge or synchronize files between courses.
- Infer semantic conflicts in source code beyond declared file/directory targets.
- Replace Git as the mechanism for optional branch or worktree isolation.
- Add remote course installation or discovery; that is a separate change.

## Decisions

### Persist a course map and keep repository history separate

Represent progress as a `courses` record keyed by COURSE-SPEC ID. Each value carries the specification path, effective delivery mode, course-local sandbox or isolation metadata, and module states. Keep first-course and started-course history at the repository level, but remove a single mutable active-course pointer as the authority for commands.

Commands resolve an explicit course ID or path first. When omitted, they infer only if exactly one started course exists; with multiple courses, interactive use asks the learner and non-interactive use reports the choices and requires a course ID. Do not silently use the most recently started course because that would reintroduce a hidden global pointer.

### Bind checksums to course identity and migrate only on writes

Include `course_id` in each new module checksum payload. This prevents a valid module record copied under another course from being accepted. Read legacy flat state into the in-memory course-map view using its stored active ID and path; preserve checksum status exactly, marking missing or mismatched checksums invalidated. Perform atomic conversion to the new on-disk shape only during an authorized state-changing command, not during status or other reads.

For legacy entries with valid old-format checksums, verify the legacy checksum before migration, then re-sign the same trusted state with the course-bound format during the authorized migration write. Never promote entries that already fail legacy validation. Keep completion evidence and `initial_failure_verified` semantics unchanged.

### Use per-course sandbox directories as the default

Resolve a course's execution root to `.speclearn/sandbox/<course-id>/` in sandbox mode, whether or not the project is a Git repository. This allows multiple isolated learning activities on the same branch and makes verification, scratch work, and scaffold creation course-local. Use a deliberately explicit isolation choice to switch a course to a Git branch or worktree; do not make a branch switch the implicit default.

Workspace and chaos modes continue to operate in the repository root. Chaos is an opt-in COURSE-SPEC mode and should be treated as shared-file work by safety checks.

### Compare normalized declared targets before shared edits

Build the set of paths for each started course from its modules' `target_files`. Normalize separators and relative components against the repository root; compare case-insensitively on Windows and case-sensitively on case-sensitive platforms. Treat a directory and any descendant as overlapping. If target declarations are absent, do not claim that a conflict is impossible: report that the area cannot be proven disjoint and offer isolation before shared edits.

On the current branch, isolated sandbox courses with separate roots and disjoint known targets proceed without interruption. If either course is in workspace/chaos mode, show a warning and permit current-branch continuation only when declared targets are disjoint; overlap or unknown target scope requires isolated branch/worktree choice. Complete the selected isolation and verify its resulting branch/worktree before creating or modifying course progress.

### Keep command handlers course-scoped end to end

Resolve the course once per command, then pass its course record, spec path, and execution root through status, start, skip, initial-failure check, normal verification, and audit. All module lookup, prerequisite reconciliation, hash verification, and state updates operate on that course record only. Course-wide audit remains limited to the selected course.

### Generate a dedicated status skill consistently

Add a shared `/slx:status` template and register it in each native adapter. Update start and verify guidance to carry the selected course ID and honor CLI collision decisions. Keep existing no-direct-state-access and explicit-skip guardrails in the shared managed section so the generated integrations remain consistent.

## Risks / Trade-offs

- [Legacy formats may contain ambiguous or incomplete course metadata] → Use only the legacy active course ID/path for migration; report missing identity rather than guessing from unrelated files.
- [A checksum format change can invalidate older valid entries if handled as a simple comparison] → Verify old-format checksums using the legacy payload before migration, then re-sign trusted entries only in an authorized write.
- [Declared target paths do not capture dynamic or undeclared edits] → Explain that collision checks cover declared targets only, and use isolation when the target area is unknown.
- [Git branch/worktree operations can fail or alter the user's checkout] → Perform safety checks first, report the exact operation, verify the selected location, and do not write progress until isolation succeeds.
- [Sandbox-local commands may rely on project dependencies or files outside the sandbox] → Keep the execution root contract explicit and surface missing dependencies or references rather than silently falling back to the repository root.

## Migration Plan

1. Read either the new course map or the existing single-course format through one normalization layer.
2. Keep legacy state read-only until a state mutation is requested; validate existing checksums before conversion.
3. On the first authorized write, atomically serialize the new course map and preserve trusted legacy fields and repository-level history.
4. Resolve existing course sandbox metadata without moving learner files automatically; report any prior branch or directory location and retain it until the learner selects the new course-local directory.
5. To roll back, retain a backup of the prior progress file for the migration operation and restore it only through an explicit recovery action; never discard course entries during downgrade.
