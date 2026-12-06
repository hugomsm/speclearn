# Design

## Context

See [proposal.md](./proposal.md) for motivation and the six capability deltas for externally visible behavior. Progress is currently parsed and written through one state module; verification runs a single module and writes completion, while `skip` writes a mastery status. All built-in adapters share command templates and managed guardrails.

## Goals / Non-Goals

**Goals:**
- Keep module checksums deterministic and ensure a read or unrelated state update cannot legitimize an untrusted entry.
- Make verification, skip, and audit mutations flow through explicit CLI operations.
- Reuse the current course/module model and test-file hashing behavior.
- Keep audit results understandable across all generated agent integrations.

**Non-Goals:**
- Protect progress against an actor who can edit both the data and the checksum algorithmically.
- Add remote storage, cryptographic keys, or a new dependency.
- Change COURSE-SPEC module definitions or test command semantics.

## Decisions

### Per-module canonical checksum

Use the existing Node crypto facilities to hash a stable serialization of the module ID, status, an ISO `state_updated_at` timestamp, and the locked test-file hash map for completed modules. Include the optional skip reason in the canonical data so the audit note is covered too. Every authorized module transition updates its timestamp and checksum; timestamps are generated at the transition, not inferred from other state.

Use an unkeyed deterministic digest rather than a random token or machine-specific secret: it is reproducible across runs and can be verified from the progress file. A checksum mismatch is reported as invalidated, never repaired on read.

### Preserve untrusted entries until explicit recovery

Validate persisted entries before applying defaults or converting their status. Surface bad or missing checksums as transient invalidation diagnostics; preserve their original checksum and do not treat their status or evidence as trusted. A write that changes course metadata or another module must not re-sign these entries. Only a successful `verify` or an explicit `skip` may replace an invalidated module's evidence and checksum. New module entries created by starting a course receive initial checksums.

Treat legacy entries without a checksum, including `skipped_mastered`, as invalidated on load. Do not rewrite the whole file simply to migrate it. An explicit successful verification or skip creates the new-format entry. Prerequisite availability must be recalculated from valid `completed` and `skipped` entries; invalidation during an audit or read must not leave descendants effectively unlocked.

### Keep all agent-initiated module transitions behind verify or skip

Move initial test-file snapshotting into `verify`, and remove the separate `lock-tests` command from the CLI contract and generated instructions. Verification should create missing snapshots through its own authorized state transition, then apply the same integrity and test checks before accepting completion. This keeps test evidence and module completion under one operation instead of creating another agent-accessible state writer.

Keep skip as a separate explicit CLI action. It changes only the requested module to `skipped`, records `skipped_at` and the optional reason, and updates prerequisite availability without creating verification evidence. `/slx:start` must require an explicit learner request and confirmation before invoking it; a diagnostic result alone is not consent. Agents may continue to use `speclearn init` and `speclearn start` for workspace and course setup; they must never manipulate the state file directly.

### Reuse verification for a sequential course audit

Resolve `verify --all` against the active course path and process its completed modules in course order. Reuse the same test-file validation, test command, and optional regression command as single-module verification. Do not run skipped modules. Collect per-module outcomes, then persist successful refreshed evidence and invalidate failures in an atomic state update. Recompute descendant availability after failures, and return a non-zero CLI result if any module fails.

Keep the single-module verification path available for recovery of an invalidated or legacy entry. An audit reports such entries as invalidated and does not treat them as completed audit candidates.

### Share adapter guardrails through the common template layer

Place the no-direct-state-access rule in the shared guardrails included by managed instructions and `/slx:*` templates. Update `/slx:start` to remove proactive skip recommendations and require confirmation for explicit skips; update `/slx:verify` to use `verify` for initial snapshots and `verify --all` for requested audits. Keep adapter-specific output paths unchanged so Claude Code, Copilot, Cursor, Antigravity, and Generic Agent receive the same behavior.

## Risks / Trade-offs

- [An unkeyed checksum can be recomputed by an actor who deliberately edits both a module and its checksum] → Treat it as tamper evidence for uncoordinated or accidental edits, not cryptographic authentication; retain test-file hashes and explicit agent guardrails. A keyed scheme would require a trustworthy secret lifecycle and is outside this request.
- [Legacy users may need to recover several module entries individually] → Preserve old files and report each affected module with the exact verify-or-skip recovery action.
- [A course-wide audit may take as long as running every completed module's tests] → Process modules in a stable order and report per-module outcomes rather than hiding progress behind one aggregate result.
- [Invalidating a prerequisite can affect previously available descendants] → Recompute availability after checksum detection or audit failure and prevent descendants from relying on invalidated state.

## Migration Plan

1. Read existing progress files without an automatic rewrite; show missing-checksum entries as invalidated.
2. Have learners run `speclearn verify <module>` or explicitly `speclearn skip <module>` to create valid new-format entries.
3. Use `speclearn verify --all` for subsequent course-wide re-verification.
4. Replace `lock-tests` guidance and the CLI contract with the integrated `verify` workflow. If rolling back to an older CLI, preserve a backup because it may not recognize the new `skipped` status.
