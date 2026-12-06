# Spec Delta

## MODIFIED Requirements

### Requirement: Explain skill workflow
The `/slx:explain [concept]` skill SHALL pause the project lab and teach a concept in an isolated scratchpad before returning, limiting code examples to eight lines.

#### Scenario: Scratchpad example is requested
- **WHEN** the student invokes `/slx:explain` with a concept
- **THEN** the skill SHALL create a minimal runnable example under `.speclearn/scratchpad/`
- **AND** SHALL keep the main lab unchanged
- **AND** SHALL never write temporary or scratchpad files inside production folders or target files

#### Scenario: Micro-example Socratic iteration
- **WHEN** explaining a concept
- **THEN** the skill SHALL demonstrate the idea using short, interactive code examples of no more than eight lines instead of long lecture text
- **AND** SHALL pose a check-for-understanding question before concluding

#### Scenario: Scratchpad concept is understood
- **WHEN** the isolated example is understood and the understanding check is confirmed
- **THEN** the skill SHALL summarize the concept and return smoothly to the main lab context

## ADDED Requirements

### Requirement: Initial Failing Test Check before implementation
The `/slx:start` skill SHALL confirm that a newly started module's feature tests fail before guiding implementation.

#### Scenario: Module tests are checked before implementation
- **WHEN** a learner begins a module before implementation
- **THEN** `/slx:start` SHALL run `speclearn verify <module> --baseline` and SHALL not guide implementation until the CLI confirms the tests fail before implementation begins

#### Scenario: Tests already pass before implementation
- **WHEN** the module's feature tests pass before any implementation code is written
- **THEN** the agent SHALL explain, “Test suite already passes with no code written—strengthen test assertions before starting”
- **AND** SHALL strengthen or guide the learner to strengthen assertions against the module's business rules and edge cases during course or module scaffolding
- **AND** SHALL rerun the Initial Failing Test Check before permitting implementation

#### Scenario: Workspace check is isolated
- **WHEN** a module runs in workspace mode with existing regression tests
- **THEN** the agent SHALL scope the Initial Failing Test Check to the module's feature-test command or cases and SHALL not use unrelated passing regression tests as evidence

### Requirement: Strict Socratic code-output boundary
Every core skill SHALL keep learner-authored module implementation under the learner's control and limit agent-authored code output during an active module to eight lines per response or interface/type signatures.

#### Scenario: Learner requests a complete implementation
- **WHEN** the learner asks the agent to write a complete module solution or full production file
- **THEN** the agent SHALL decline, offer a progressive hint or a short scratchpad example, and SHALL not output the implementation

#### Scenario: Learner already knows the module
- **WHEN** the learner says they already master the topic and explicitly asks to move on
- **THEN** the agent MAY remind them that they can request `speclearn skip <module>` and SHALL follow the explicit confirmation rules for skipping
