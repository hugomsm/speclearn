# Design

## Context

See [proposal.md](./proposal.md) for motivation and the six capability deltas for user-visible behavior. Each COURSE-SPEC module already has a `verification.test_command` and may have a separate `regression_command`; the current verifier runs the feature command and then the regression command before completion. The current CLI has no Initial Failing Test Check, and shared adapter templates are the source for all built-in `/slx:*` experiences.

The in-progress `state-integrity-and-audited-skip` change introduces per-module `state_checksum` values. This change extends that same checksum contract with initial test-failure evidence rather than introducing a parallel integrity mechanism.

## Goals / Non-Goals

**Goals:**
- Confirm that module-specific tests fail before the mentor guides implementation.
- Require verified initial test-failure evidence for newly started modules before normal verification can complete them.
- Preserve existing completed progress without claiming it has initial test-failure evidence.
- Make code-output limits consistent across generated agent integrations.

**Non-Goals:**
- Infer test quality solely from source inspection or attempt to classify every kind of test failure.
- Run a full regression suite as part of the Initial Failing Test Check.
- Change the COURSE-SPEC schema or add a new test-check command.
- Prevent learners from editing files; keep the mentor and CLI boundary explicit and deterministic.

## Decisions

### Use the existing verify option for the Initial Failing Test Check

Keep `speclearn verify <module> --baseline`, called by `/slx:start` before implementation. Describe this option to learners as the Initial Failing Test Check. This keeps module selection explicit and routes the resulting evidence through the existing verification CLI rather than adding another state-writing command or making course startup run every module's tests.

This option runs the selected module's `verification.test_command` and does not run its `regression_command`. When checked before implementation, a launched feature-test command that exits non-zero confirms the tests fail as expected; an exit code of zero means the tests already pass before code is written and must be strengthened; a process that cannot launch is an operational error, not evidence that the feature tests failed. A successful check records `initial_failure_verified: true`, captures applicable test-file hashes, and updates the module checksum. Repeating the check after valid evidence is recorded must not erase that evidence.

### Scope the check to module feature tests

Use the existing per-module `verification.test_command` for the Initial Failing Test Check. In workspace courses, `/slx:propose` and `/slx:start` must ensure that command targets the module's feature tests or cases; the broader `regression_command` remains a post-feature check. In sandbox courses, run the declared module command before the learner starts implementation. No COURSE-SPEC field is needed.

If the tests pass before any implementation code is written, the agent must stop the implementation flow and strengthen the focused test assertions against business rules and edge cases, then repeat the Initial Failing Test Check. The agent should explain: “Test suite already passes with no code written—strengthen test assertions before starting.” This scaffolding may modify only the module's test files; it must not write implementation code. Test scaffolding is the explicit exception to the no-solution rule, not permission to generate production code.

### Bind evidence to the state checksum and gate completion

Newly initialized modules carry `initial_failure_verified: false`; a successful initial test-failure check changes it to true and updates the per-module checksum. Normal verification checks both the flag and its checksum before running completion logic. The canonical checksum payload introduced by the existing integrity change must include this flag whenever present, including in completed entries.

Apply the gate to new and unfinished modules. Grandfather already-completed entries that predate the Initial Failing Test Check: do not invent test-failure evidence or invalidate them solely because the new field is absent. Other integrity checks, including a checksum mismatch, still apply independently.

### Enforce code-output limits in the shared skill templates

Keep the limit in shared `SLX_COMMAND_TEMPLATES` and adapter guardrails so every harness receives it. Limit active-module code emitted per response to eight lines, except interface/type signatures; prohibit complete module solutions and full production files. Reduce `/slx:explain` examples from the existing 15-line limit to eight and keep them under `.speclearn/scratchpad/`. `/slx:start` may provide brief partial scaffolding, never a working solution. When full code is requested, decline gently and offer one progressive hint, a short scratchpad example, or—if the learner explicitly asks to move on—the existing confirmed skip flow.

## Risks / Trade-offs

- [A non-zero test exit may come from an assertion failure unrelated to the missing feature] → Report the command and captured output, treat command-launch errors separately, and require module-specific feature-test commands rather than broad regression commands.
- [Flaky feature tests can make a genuine initial test failure appear inconsistent] → Store evidence only from a launched run and preserve its test-file hashes so later edits are detectable.
- [Existing unfinished modules have no initial test-failure record] → Require an explicit Initial Failing Test Check before their next implementation or completion; keep previously completed modules grandfathered.
- [An eight-line output cap limits how much code an agent can show at once] → Prefer questions, interface/type signatures, and short focused snippets; keep full understanding checks conversational.
- [Agent-written test scaffolding can still overstep into implementation] → Restrict scaffold edits to the module's declared feature-test files and test assertions; never allow production solution code.

## Migration Plan

1. Preserve existing completed modules without setting `initial_failure_verified` retroactively.
2. Initialize newly started modules with `initial_failure_verified: false`; require `/slx:start` to run `verify <module> --baseline` before implementation.
3. Require unfinished legacy modules to confirm their tests fail before further implementation or completion.
4. Update generated adapter instructions and README examples to use the `--baseline` option and the eight-line code-output limit.
