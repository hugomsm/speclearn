# Proposal

## Why

SpecLearn currently validates course files but gives learners no consistent way to discover and reuse COURSE-SPEC courses shared by other developers. Installing a course from a local folder or GitHub source should be simple, while validating the document and safely handling its bundled test harness before it becomes part of the workspace.

## What Changes

- Add `speclearn add <source>` for local COURSE-SPEC files or folders, GitHub shorthand and URLs, and direct HTTPS raw-file URLs.
- Safely stage a course and its accompanying harness under `.speclearn/specs/<course-id>/`, preserve useful relative file paths, and reject unsafe paths or unsupported source types.
- Run the existing `speclearn lint` checks on the staged course before finalizing installation; never execute install hooks, package scripts, or course test commands while adding.
- Detect an already-installed course with the same COURSE-SPEC `id`; prompt before replacement in interactive use and require `--force` for non-interactive replacement.
- Add `speclearn list` to show installed course IDs, titles, and aggregate progress status (`not_started`, `in_progress`, or `completed`) with completed and skipped module counts where applicable.
- Read course status from both legacy single-course progress files and the `courses.<course_id>` state map, without changing progress during listing.
- Add focused tests for local and mocked remote sources, invalid specs, unsafe bundles, overwrite handling, and course status listing.

## Capabilities

### New Capabilities

- `course-library`: Resolve, validate, safely install, replace, and list reusable local and remote COURSE-SPEC course packages.

### Modified Capabilities

- `cli-entrypoint`: Add `speclearn add <source> [--force]` and `speclearn list` with predictable errors and output.

## Impact

- **CLI and course files:** `src/cli.ts`, `src/parser/load-spec.ts`, `src/lint/static.ts`, and a new source-resolution and installation module.
- **Filesystem safety:** Stage into a temporary directory, reject symlinks and path traversal, skip Git metadata and dependency directories, and atomically finalize only after validation.
- **Progress reporting:** Read the current legacy progress form and the planned per-course state map without mutating `.speclearn/state/progress.json`.
- **Tests and docs:** Add focused mocked-source and CLI tests and document accepted source formats, validation, overwrite behavior, and listing in `README.md`.
- **Dependencies:** Prefer the existing Node.js filesystem/network APIs and Git CLI; no package scripts or course-provided commands run during installation.
