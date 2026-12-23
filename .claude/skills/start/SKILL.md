---
name: start
description: Opens a work session. Reads its brief or handoff, agrees the task with the user and sets up current-work.md.
argument-hint: '[brief or handoff file, or a task]'
disable-model-invocation: true
---

# Start a work session

This is a work session: one task, from its brief to its report. What it may write is in `CLAUDE.md`, _Session types_.

## 1. Look before touching anything

- `git status` and the current branch. If there are uncommitted changes, show them and ask: they may belong to another session.
- `docs/tracking/current-work.md`. Below its header (the part before the first `##`) it should be empty, or have everything ticked.
  - **Something open:** it's either this session's own task, half done, or something left over from another. Find the task (step 2), then compare it with the _Task_ section, which names its brief and its branch:
    - **Same one:** it names the brief, plan or task the user gave, or the handoff given says it continues it. Keep the file, skip step 5 and go on from where it says. Say in step 4 that you're continuing it, so the user can correct you.
    - **Another one:** list what's open and ask what to do with each item. Don't clear it on your own: it may be the only record.
    - **The user gave no task, or it isn't clear:** say which task is open and ask whether to continue it or start another.
  - **A session is paused on it** (its handoff says so): leave the file alone and use `docs/temp/current-work-<topic>.md` in its place for this whole session.

## 2. Find the task

Given: $ARGUMENTS

- A file name: look for it in `docs/temp/`.
- A task in words: find it in `docs/tracking/next-steps.md` or `known-issues.md`.
- Nothing: the brief or handoff in `docs/temp/` if there's only one. Otherwise list the options, with the first items of _Order_, and ask.

If the brief names a branch and it isn't the current one, say so and ask before switching.

## 3. Read

What the brief points to; the task's workflow in `docs/methodology.md`; and `electron/CLAUDE.md` or `angular/CLAUDE.md` for the side it touches. If the task has a plan (`docs/temp/*-plan.md`), it continues at the first unticked step; if the brief has _Parts_, at the first unticked one, and it says whether this session does only that one.

Check the brief against the code as you go. It may have been written a while ago.

## 4. Agree it

Tell the user, briefly: the task as you understand it, what's out of scope, what doesn't match or isn't clear, and the first step with the gate it leads to. Wait for their answer before building anything.

## 5. Write it down

Reset `current-work.md`: keep its header exactly as it is, and replace the rest with:

```markdown
## Task (<date>)

What and why, in two or three lines. Brief: `docs/temp/…`. Branch: `…`.

- [ ] The steps, from the workflow or the plan.

## Decisions

What's decided along the way, with the reason and the alternatives, until it's in its doc (`docs-guide.md`). When a trial ends, replace it with the outcome.

## Notes

## Open
```

Keep it up to date as the work goes: `/catch-up` and `/close` are only as good as this file. If the brief has _Parts_, tick them there too, and add any that comes up.
