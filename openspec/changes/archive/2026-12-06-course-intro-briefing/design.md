# Design

## Context

See [proposal.md](./proposal.md) for motivation and user-visible scope. The shared `SLX_COMMAND_TEMPLATES.start` template feeds each built-in adapter, so one concise template update can keep `/slx:start` behavior consistent.

Today, `.speclearn/config.yaml` stores workspace setup data, while `.speclearn/state/progress.json` holds only the active course and its module states. `startCourse` replaces that active-course state when a different course starts. Supporting `first-time` and course resumes therefore requires persistent course-start history, not just inspecting the current module list.

## Goals / Non-Goals

**Goals:**
- Keep the briefing decision deterministic and use one source of truth for CLI starts and `/slx:start`.
- Preserve per-course and repository-wide course-start history when switching courses.
- Keep user preferences separate from the existing YAML configuration and preserve unrelated config keys.
- Keep the generated welcome short, language-matched, and before the first diagnostic question.

**Non-Goals:**
- Change COURSE-SPEC fields or course content to store onboarding preferences.
- Make the briefing part of verification, module completion, or prerequisite state.
- Have the agent inspect `.speclearn/state/` directly to decide whether to show the briefing.
- Add an interactive initialization prompt; the `config set` command provides explicit configuration.

## Decisions

### Store the preference in a dedicated JSON file

Use `.speclearn/config.json` for `course_intro`, as requested, and leave the existing `.speclearn/config.yaml` untouched. The preference has three supported values: `new-course`, `first-time`, and `never`; an absent value resolves to `new-course`. The initializer creates a default JSON file only when missing, and configuration writes preserve unrelated keys. Invalid JSON or an unsupported value produces an explicit error rather than silently resetting user settings.

An alternative was to add this preference to `config.yaml`. That would conflict with the requested JSON location and mix a new user preference into an existing setup file, so it is not used.

### Persist course-start history in progress state

Extend progress state with course-introduction history that survives active-course switches. Record the first course started in the repository and the course IDs already started; the active course's existing module statuses remain the evidence for whether its first module has begun. This lets `new-course` show once on a course's first activation, `first-time` target only the repository's first course, and both modes skip a resume. Preserve this history when `startCourse` initializes the next active course.

For legacy progress without history, treat the existing active course as already started. Do not infer prior course IDs that the file never recorded. The intro history is onboarding metadata only; it does not unlock modules or count as completion evidence.

An alternative was to keep only the current active module array. That cannot distinguish a resumed course from a new course after switching away, so it would fail the stated behavior.

### Resolve the decision in the CLI and pass it to the mentor

Add `--intro` and `--no-intro` as mutually exclusive, per-invocation options on `speclearn start`; they override the saved preference without changing it. Add `speclearn config set course_intro <mode>` for persistent changes. The `start` result and terminal output expose a clear `show` or `skip` decision for `/slx:start` to follow. The skill forwards its corresponding slash-command override to the CLI and uses the returned decision instead of reading progress state itself.

The explicit override takes precedence over config, which takes precedence over course history. Without an override, `never` always skips; `new-course` shows for a course not previously started; `first-time` shows only when no earlier course-start record exists. Conflicting override flags fail clearly.

### Render the briefing as a compact, course-specific introduction

When due, `/slx:start` uses the selected COURSE-SPEC goal and module IDs/titles to create an approximately 8–12-line briefing in the active course or learner language. Keep the module roadmap compact while naming every module. Include a short explanation of question-led mentoring and progressive hints, then `/slx:explain`, `/slx:verify`, and the confirmed `speclearn skip <module>` workflow. End with one concise tip that setting `course_intro` to `never` in `.speclearn/config.json` disables future introductions. Ask the first diagnostic question only after the briefing; on resumes, skip directly to the active module.

The shared start template is the source for Claude Code, GitHub Copilot, Cursor, Antigravity, and Generic Agent output. Keep it scannable and within the adapter system's template-length guidance.

## Risks / Trade-offs

- [The active module progress currently replaces the prior course's module list] → Preserve a separate course-start history when switching courses and cover switching in tests.
- [Older progress files cannot reveal courses that were already replaced] → Infer the active course as started, but do not claim unknown prior history.
- [Long courses may not fit every module name in 8–12 lines] → Compact the module roadmap into as few lines as possible without omitting modules; treat the requested length as approximate.
- [The CLI and slash skill could disagree about whether to show the introduction] → Have the CLI resolve and report the decision, and require `/slx:start` to follow it.

## Migration Plan

1. Keep `.speclearn/config.yaml` unchanged and create `.speclearn/config.json` with `course_intro: "new-course"` only when JSON config is absent.
2. Read legacy progress without intro-history fields by inferring that its active course has already started.
3. Preserve accumulated course-start history on every future course activation; do not rewrite historical module completion data.
4. Update `/slx:start` templates and README documentation, then verify the generated adapter output and configuration behavior with focused tests.
