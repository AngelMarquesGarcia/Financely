---
name: handoff
description: Writes a handoff so another session can take over, either for something this task needs first or to continue the same task in a fresh session. Use when the user asks for a handoff or wants to move work to another session.
argument-hint: '[topic]'
---

# Handoff

Topic: $ARGUMENTS

The new session will have this file and the project, and nothing else. Anything the user would have to explain again belongs in it.

There are two cases; if it isn't clear which, ask:

- **Something this task needs first** (a screen that needs a new functionality): this session pauses, and resumes with the other's report.
- **The same task, in a fresh session** (this one has grown too long): this session ends.

## 1. Leave things in order

- Bring `docs/tracking/current-work.md` up to date. If this session pauses, write at the top of its task: `**Paused** (<date>): waiting for docs/temp/report-<topic>.md.`
- List the uncommitted files. Suggest committing first: both sessions share the folder, so loose changes get mixed up with the other's.

## 2. Write `docs/temp/handoff-<topic>.md`

```markdown
# Handoff: <topic>

Date, from which task, case (needed first / same task), branch.

## What to do

The goal, the scope, and what's out. Kind of task and the workflow step it's at.

## State

What's done, what's halfway, and the uncommitted files with whose they are.

## Decided

Each decision with its reason, and the options already ruled out, so they aren't discussed again.

## Open

Questions still to settle with the user.

## Files

The ones that matter, and what each has to do with this.

## Where to resume

The exact next step.

## What the report must bring back

Only when this session is waiting: the interface it needs (names, parameters, results, errors).
```

When this session is waiting, add to _State_: "`current-work.md` belongs to the paused session; use `docs/temp/current-work-<topic>.md`". Otherwise `/start` would find it full and might clear it. When it's the same task in a fresh session, write instead: "`current-work.md` is this task's: continue it".

## 3. Hand over

Give the user a short summary to check, then: open a new session in `Financely/` and type `/start handoff-<topic>.md`. When this session is waiting, they come back here once the report exists: read it, check that the interface is what was asked for, and take the pause out of `current-work.md`.
