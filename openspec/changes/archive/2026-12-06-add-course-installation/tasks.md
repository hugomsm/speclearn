# Tasks

## 1. Source Resolution

- [x] 1.1 Resolve local file/directory, GitHub shorthand/URLs, and HTTPS raw-file sources into a temporary package; verify with mocked remote-response tests and local-source fixtures.
- [x] 1.2 Reject unsupported protocols, invalid redirects, ambiguous directories, and failed fetches without workspace changes; verify with source-resolution failure tests.

## 2. Safe Installation and Validation

- [x] 2.1 Stage regular package files with preserved relative paths, safe COURSE-SPEC IDs, and traversal/symlink/metadata exclusions; verify unsafe-path tests prove writes stay inside staging.
- [x] 2.2 Invoke the existing static lint checks on staged COURSE-SPEC content before final installation, without running test commands or scripts; verify malformed-course, lint-error, and successful-install tests.
- [x] 2.3 Finalize validated packages atomically under `.speclearn/specs/<course-id>/` and preserve existing installs on fetch, staging, lint, or cleanup failures; verify install rollback and path-isolation tests.

## 3. Conflict Handling and Course Listing

- [x] 3.1 Add interactive confirmation and non-interactive `--force` handling for matching course IDs; verify accepted, declined, forced, and rejected replacement cases.
- [x] 3.2 Implement `speclearn list` with installed course metadata and read-only legacy or `courses.<course_id>` progress summaries; verify not-started, in-progress, completed-with-skips, invalid-course, and no-state cases.
- [x] 3.3 Add CLI integration tests for `add` and `list` help, output, error codes, and unchanged progress state; verify through the focused CLI test suite.

## 4. Documentation and Integration

- [x] 4.1 Document accepted source forms, safe installation, lint-before-install behavior, `--force`, and list status meanings in `README.md`; verify command examples match `speclearn add --help` and `speclearn list --help`.
- [x] 4.2 Run focused course-library and CLI tests plus `pnpm typecheck`, `pnpm lint`, and `pnpm build`; resolve any integration failures.
