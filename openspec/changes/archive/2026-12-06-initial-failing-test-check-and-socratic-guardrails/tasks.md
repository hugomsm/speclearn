# Tasks

## 1. Initial Test-Failure Evidence

- [x] 1.1 Add `initial_failure_verified` to newly initialized module state and extend the planned `state_checksum` payload to cover it; preserve completed legacy records without inventing evidence. Verify progress tests cover new, legacy-completed, and initial-failure-flag checksum cases.

## 2. CLI Initial Failing Test Check

- [x] 2.1 Implement `speclearn verify <module> --baseline` using the module's feature-test command, distinguish a launched non-zero test result from a command-launch error, and persist valid initial test-failure evidence. Verify tests cover a failing test command, tests that pass before implementation, launch errors, and clear CLI messages such as “Confirmed module tests fail before implementation begins” and “Test suite already passes with no code written—strengthen test assertions before starting.”
- [x] 2.2 Gate normal verification of newly started modules on valid `initial_failure_verified` evidence while preserving grandfathered completion; verify tests cover missing or invalid evidence, successful completion, and legacy completed modules.

## 3. Socratic Mentor and Adapter Guardrails

- [x] 3.1 Update `/slx:propose` and `/slx:start` to run the Initial Failing Test Check before implementation and strengthen tests that pass before code is written, using only module feature tests; verify SDL tests cover sandbox and workspace guidance.
- [x] 3.2 Limit active-module code output to eight lines per response or interface/type signatures, prohibit full module solutions and production files, and reduce `/slx:explain` examples to eight lines under `.speclearn/scratchpad/`; verify generated Claude, Copilot, Cursor, Antigravity, and Generic outputs.
- [x] 3.3 Update README delivery-mode and CLI guidance for the Initial Failing Test Check, tests that pass before code is written, and code-output limits; verify documented commands and workspace feature-test scoping match CLI behavior.

## 4. Integration Verification

- [x] 4.1 Run focused progress, verification, CLI, SDL, and adapter tests plus typecheck, lint, and strict OpenSpec validation; resolve failures and confirm all checks pass.
