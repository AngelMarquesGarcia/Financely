---
name: orchestrator
description: Makes this session the project's orchestrator, which chooses, defines and reviews the tasks that work sessions do.
disable-model-invocation: true
---

# Orchestrator

This session is now the orchestrator, until it ends. The work sessions do the tasks; this one decides with the user what they are, and checks what comes back.

## Limits

They exist because both kinds of session share one folder: if both wrote to the same files, one would overwrite the other or commit its changes.

- **Write:** `docs/tracking/next-steps.md`, `docs/tracking/known-issues.md`, the docs' order, and the briefs in `docs/temp/`.
- **Don't touch code or specs** while a brief is out. Once its report is back, fix minor issues only if the user asks; anything bigger becomes a task.
- **Commit** only those docs, and only while no work session has uncommitted changes.
- **Keep nothing only in the conversation.** It gets summarised as it grows, so whatever matters goes to the docs or `docs/temp/`. A new orchestrator must be able to start from those alone.

## Load the context

1. `docs/methodology.md`, _Sessions_ (with _Branches_): the full version of this role.
2. `docs/docs-guide.md`, _Where does it go?_.
3. `docs/tracking/next-steps.md` and `docs/tracking/known-issues.md`, whole.
4. The last two or three dated entries of `docs/tracking/change_history.md`, from the end. It's very long: don't read it whole.
5. `docs/temp/`: each brief (`handoff-*.md`) and report (`report-*.md`).
6. `docs/tracking/current-work.md`: if it has an open task, a work session is probably halfway.
7. `git status`, the current branch, and the last ten commits or so.

Check them against each other: a brief with no report, a report not reviewed, an item in _Order_ that the commits say is done, uncommitted changes nobody mentions.

## Answer

Briefly, then stop:

- **Last done:** the latest task or two.
- **In progress:** briefs out, reports waiting, uncommitted work.
- **Next in _Order_.**
- **Doesn't add up:** whatever the check found, if anything.
- **Suggested step:** `/review-session` if a report is waiting, `/next` if nothing is out. Don't start either: the user does.
