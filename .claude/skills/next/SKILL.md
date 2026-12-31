---
name: next
description: Orchestrator only. Proposes the project's next task, agrees its scope with the user and writes the brief for a work session.
argument-hint: '[task, if you already have one in mind]'
disable-model-invocation: true
---

# Next task

Ends with a brief that a fresh session, with none of this conversation, can work from.

If this session isn't the orchestrator, say so and suggest `/orchestrator` first. If a brief is already out or a report hasn't been reviewed, say that before anything else: sessions take turns, so the next task normally waits.

## 1. Propose

The user may have named a task: $ARGUMENTS

If not, choose from `docs/tracking/next-steps.md` (_Order_ first, then _Work queued_) and `docs/tracking/known-issues.md`. _Order_ is the user's, so follow it unless something speaks against it: a dependency, a bug that corrupts data, a pending decision that blocks the task. Then say so and propose the change.

Give one recommendation, with:

- **Why now.**
- **Kind**, which sets its workflow in `docs/methodology.md`: new screen, new component, new functionality, rework or backlog.
- **Scope:** what's in, and what's out on purpose. Leaving things out is what keeps a task small. If it's big, propose its parts (e.g. stat cards, charts, lists), and ask whether each gets its own session or they're done in a row in the same one.
- **What the user has to decide** before or during it.

Add one or two alternatives, a line each. Then wait for the user.

## 2. Check before writing

Read the docs and look at the code the task touches. A brief built from next-steps alone repeats whatever is out of date there. If something turns out different from what was agreed, go back to the user.

If the task depends on something uncertain (whether a library can do it, whether two pieces fit), try it first, quickly and outside the project (the scratchpad). The brief says what was tried, and what wasn't.

## 3. Branch

Suggest one when the task will take many commits or might be dropped halfway; a small fix doesn't need it. If the user wants it, check that the working tree is clean, then:

```bash
git switch -c feature/<task> develop
```

## 4. Write the brief

`docs/temp/handoff-<task>.md`:

```markdown
# Brief: <task>

Date, kind (screen / component / functionality / rework / backlog), branch (or "develop").

## Goal

What must be true at the end, and why it's being done now.

## Scope

In: …
Out: … (with the reason, so nobody adds it back)

## Parts

Only for a big task. One session, or one per part: as the user chose.

- [ ] Each part, in order, with what it includes. Ticked as they're done.

## Context

How it works today, with file paths. The docs to read first, and which section.

## Decided

What the user has already settled, with the reason.

## Open

Questions to settle with the user, and at which step.

## Done when

Checks someone else could run: behaviour, tests, docs to update.

## Watch out for

Pitfalls, rules and known issues (`KI-n`) that apply.
```

For components, leave out what isn't drawn, or ask for the sketch now.

Leave out whatever the project's docs already say: point to them. Show the user a short summary, not the whole file.

## 5. Hand over

Tell the user to open a new session in `Financely/` and type `/start handoff-<task>.md`. From here until the report is back, code and specs are the work session's.
