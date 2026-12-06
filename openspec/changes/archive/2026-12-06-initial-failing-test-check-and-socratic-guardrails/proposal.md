# Proposal

## Why

Current verification checks whether a module's tests pass after implementation, but it does not prove that the tests would have caught a missing implementation. At the same time, existing mentor templates can still emit substantial code, making it easier for an agent to take over the learner's work despite the Socratic intent.

## What Changes

- Add an Initial Failing Test Check using `speclearn verify <module> --baseline` for `/slx:start` to run a module's feature tests before implementation. A launched test command must exit non-zero to set `initial_failure_verified`; if the tests pass before code is written, block implementation until the agent strengthens assertions against business rules and edge cases.
- Require normal `speclearn verify` to confirm the recorded initial test failure before completing a module, and include `initial_failure_verified` in the module checksum when completed.
- Preserve already-completed modules that predate the Initial Failing Test Check without inventing evidence.
- In workspace mode, scope the check to the module's feature-test command/cases, not the unrelated regression suite.
- Update `/slx:propose` and `/slx:start` scaffolding guidance to identify empty or trivial tests—tests that pass before any code is written—and strengthen them before implementation begins.
- Tighten `/slx:start` and `/slx:explain` code-output rules: no complete module solutions or production files, at most eight lines of code per response (or interface/type signatures), and isolated walkthroughs only under `.speclearn/scratchpad/`.
- Add tests for passing versus failing Initial Failing Test Checks, verification gating, and adapter-generated guardrails.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `learning-progress-state`: persist `initial_failure_verified` and include it in completed-module integrity data.
- `anti-tampering-verification`: protect the initial test-failure evidence as part of module verification state.
- `deterministic-module-verification`: confirm module tests fail before implementation and require that evidence before completion.
- `cli-entrypoint`: expose the initial test-failure check through `verify` and report passing tests or command errors clearly.
- `sdl-pedagogy-skills`: require the Initial Failing Test Check before implementation and enforce strict code-emission limits.
- `agent-adapter-system`: propagate the updated mentoring rules to every built-in adapter.

## Impact

Expected implementation areas include `src/commands/verify.ts`, `src/cli.ts`, `src/state/progress.ts`, `src/adapters/templates.ts`, and the progress, verification, CLI, SDL, and adapter tests. Existing per-module `verification.test_command` provides the module test command for the Initial Failing Test Check; no COURSE-SPEC field or dependency change is planned. In workspace courses, that command must target the module's feature tests, with broader regression checks remaining separate.
