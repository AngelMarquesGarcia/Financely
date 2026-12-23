---
name: review-session
description: Orchestrator only. Reviews the work a session has just closed, updates the tracking docs and, if it had a branch, merges it into develop once approved.
argument-hint: '[report file]'
disable-model-invocation: true
---

# Review a work session

Report: $ARGUMENTS (if empty, the one in `docs/temp/report-*.md`; if there are several, ask).

The report says what its author believes happened. This review exists to find what they couldn't see: check the work itself, with the wider context this session has. Take nothing as done because the report says so.

## 1. Read

The brief, then the report, then the whole diff: `git diff develop...feature/<task>`, or the commits the report lists. If there are uncommitted changes, ask whose they are before going on.

## 2. Check

- **Against the brief:** each _Done when_, and whether anything in or out of scope was missed or added.
- **Against the project:** read the code around each change, not only the diff. Who else calls it? Does it repeat something that exists? Does it follow `electron/CLAUDE.md` or `angular/CLAUDE.md`? For anything that writes data, `docs/functional/backend/rules-enforcement.md`.
- **Decisions:** any agreed decision changed along the way, or anything that goes against `docs/decisions.md`. New entries: is each one worth having, and is any missing?
- **Docs:** `/docs-check`, and that what they say about the change is true.
- **Tests:** `/check`, and whether the new tests would fail if the feature broke.
- **Running:** use the feature in the app as a user would, including the odd cases: empty, very long, cancelled halfway, done twice. `/check` says how to run it safely.
- **`/code-review`** at medium on the same diff. Higher levels cost much more: only if the user asks.

Confirm each finding before reporting it: reproduce it, or follow the code to the end. Mark what couldn't be confirmed as suspected.

## 3. Report

1. **Verdict:** ready, ready after fixes, or needs another session.
2. **Findings** by severity, each with its `file:line`, what goes wrong and when, and a suggested fix.
3. **What was checked** and how, and what wasn't.
4. **From the report:** its doubts, and each item meant for next-steps, known-issues or `decisions.md`, with a recommendation (add, change, drop). The work session hasn't asked the user about them.
5. **The workflow:** each of its notes, plus what this session noticed, with a recommendation. What the user agrees to is written in `docs/methodology.md` and the skills in step 4.

Then wait. Fix only what the user asks for, and only minor issues, on the same branch; anything bigger becomes a task.

If the user applies a finding with its button, answer in one line, unless something went wrong or was done differently: they're still reading the review.

## 4. Update the tracking docs

With the user's approval of the items:

1. Add them to `next-steps.md`, `known-issues.md` (next free `KI-n`) and `decisions.md` (next free `DEC-n`), and remove what this task solved.
2. Update _Order_, and write the workflow changes the user agreed to in `docs/methodology.md` and the skills (and `docs/skills.md`).
3. `/commit`, on the task's branch if it has one, so it goes in the same merge.
4. Delete the brief and the report. They're gitignored, so they can't be recovered: first make sure everything in them that still matters is in the docs. If the brief has _Parts_ left to do, keep it and delete only the report.
5. Empty `current-work.md` down to its header, without asking, once everything in it has been moved. If something in it hasn't, ask about that first.

## 5. Merge the branch

Only if there is one, and only after the user says yes to the merge itself; approving the review isn't that.

```bash
git switch develop
git merge --squash feature/<task>
```

Before it, `git status` must be clean. Commit the result with `/commit`, as one commit whose message sums up the task and names the branch. The hook bumps the version, since this is `develop`. If there are conflicts, stop and show them.

Keep the branch: it's the detailed history. It isn't worked on again, because git doesn't know a squashed branch was merged.
