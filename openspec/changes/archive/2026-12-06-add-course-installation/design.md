# Design

## Context

See `proposal.md` for motivation and scope. The repository already has a COURSE-SPEC loader, recursive course discovery, static lint diagnostics, and one CLI entrypoint. `loadSpec` accepts a file path; lint resolves references from the project root. Progress is currently a legacy single-course structure, with a concurrent `courses.<course_id>` model proposed in `support-concurrent-courses`.

## Goals / Non-Goals

**Goals:**

- Reuse the canonical parser and linter rather than introducing a second validation path.
- Treat all downloaded or local package content as untrusted data and make installation atomic.
- Keep installed package files separate from learner progress and existing courses.
- Make course listing read-only and compatible with both progress formats.

**Non-Goals:**

- Automatically install dependencies or execute course commands.
- Execute the bundled tests during installation; use `speclearn lint` for static validation only.
- Update or merge files outside the selected package directory.
- Add course publishing or registry authentication.

## Decisions

### Normalize sources into a temporary package directory

Resolve a local file, local directory, GitHub shorthand/URL, or HTTPS raw-file URL into a temporary directory. A single COURSE-SPEC file creates a spec-only package; a directory or repository path supplies the package root and accompanying harness. For repositories, retrieve content as data without checking out or running repository hooks. Reject unsupported protocols and unsafe redirects.

Require exactly one course document for a package-directory source. Derive the destination ID from the parsed COURSE-SPEC `id`, not from a remote repository name or filename.

### Validate staged content before replacement

Copy regular files while preserving package-relative paths. Reject symlinks, absolute paths, traversal, and files escaping the package root; exclude `.git`, dependency folders, and `.speclearn/state/`. Do not run package managers, lifecycle scripts, hooks, `test_command`, or other source-controlled commands.

Place the candidate at a temporary sibling path under `.speclearn/specs/` and run the existing static lint function against the staged course. The linter resolves test references relative to the project, so package-relative `test_files` references must be represented using their final installation-relative paths before linting; retain the course's test command as declarative data, without executing it.

Only after lint reports no errors should the installer move the candidate into `.speclearn/specs/<course-id>/`. For replacement, retain the current package until the candidate is valid, then replace only that course directory. Clean temporary data on failures and report cleanup errors.

### Use safe HTTPS source handling

Accept GitHub shorthand, HTTPS GitHub repository/content URLs, and direct HTTPS raw-file URLs. Reject non-HTTPS network sources, embedded credentials, URL paths that escape the requested repository/package, and redirects that leave HTTPS. Keep remote retrieval isolated from installation so a fetch or parse failure cannot alter installed data.

### Make overwrite behavior explicit

If the course ID is already installed, ask for confirmation in an interactive terminal. In non-interactive use, fail with instructions to pass `--force`. Apply `--force` only to replacement of the same course ID; it does not authorize overwriting unrelated directories.

### Derive course-list status without mutating state

Discover installed course files through existing recursive discovery and parse each with `loadSpec`. Read progress as data only, supporting the current active-course fields and the proposed `courses.<course_id>` map. A course without state is `not_started`; a started course with unresolved modules is `in_progress`; a started course whose modules are all `completed` or `skipped` is `completed`, while the output reports completed and skipped counts separately. Invalid course documents produce visible per-course errors instead of disappearing from the list.

## Risks / Trade-offs

- [Remote sources can be large or unavailable] → Bound download and extracted content size, use clear network errors, and leave the installed course untouched on failure.
- [A source can contain malicious path entries or symlinks] → Validate every relative path before copying and reject entries that escape the source or destination root.
- [A static lint pass cannot prove a downloaded test harness is safe or runnable] → Never run course commands during `add`; report lint warnings and let learners choose when to start and verify a course.
- [Replacing a package can remove locally customized course files] → Require an explicit prompt or `--force`, and replace only after a fully staged candidate passes lint.
- [Progress can reference a course document path that moves during installation] → Keep course IDs stable and make listing join progress by ID rather than relying on a global active path.

## Migration Plan

No progress migration is required. Install new files beneath `.speclearn/specs/<course-id>/` and leave progress untouched. Listing reads the legacy and course-map progress shapes without writing either. On replacement, stage and validate first, then atomically swap only the matching installed course directory; preserve a recoverable old directory until the swap succeeds.
