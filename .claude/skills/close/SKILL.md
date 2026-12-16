---
name: close
description: Closes a work session. Goes through what's still open, writes the change history entry, offers to commit and writes the report for the orchestrator.
disable-model-invocation: true
---

# Close the session

**First, check that this is the conversation that did the work:** `current-work.md` and the uncommitted changes must be what was done here. If they aren't, stop and say so. A report written from the wrong conversation would be made up; `/catch-up` finds the right one.

Afterwards this conversation is gone for practical purposes: whatever isn't in the docs, the commits or the report is lost.

In the orchestrator there's no report to write: check that everything that matters is in the docs, offer to commit them, and stop.

## 1. What's still open

Read `docs/tracking/current-work.md` (or the one this session uses), `git status` and the brief's _Done when_. List everything open and, for each, recommend one: fix it now, pass it to known-issues, pass it to next-steps, or drop it. **The user decides each one; nothing is moved without asking.**

Include what was said in the conversation and never written down, and check that each entry under _Decisions_ is in the doc it belongs to: what's true now, in the functional doc; why, in `docs/decisions.md` if someone might later question it. Propose those entries to the user, main or minor, and leave the trivial ones out. If the task had a spec, its status too (_Implemented_, if it's all built).

## 2. Check

`/check` if code changed since its last run, and `/docs-check`. Fix what they find, or add it to the list above.

## 3. Change history

Add an entry at the end of `docs/tracking/change_history.md`, following its header: in Spanish, append-only, one per unit of work.

- Under today's date (`## DD/MM/YYYY`), or under the last heading if it's already today's.
- What was done and how it came about: what changed along the way matters more than the list of files, since it will be the source for the report. Cite the decisions by id (`DEC-n`) instead of repeating their reasons.
- Minor work gets one line.

Don't run prettier on this file: it would reformat old entries.

Show the entry to the user before committing.

## 4. Commit

Offer it, and use `/commit` if the user agrees. If they don't, the report says what's uncommitted.

## 5. Report

`docs/temp/report-<task>.md`, for a reader who wasn't here:

```markdown
# Report: <task>

Date, brief, branch, commits.

## Done

Each point of the brief's _Done when_, and how it was checked.

## Decisions

Those taken during the work: the ids of the ones in `decisions.md`, and the rest with their reason. First, any that differs from the brief.

## Tested

What was run and its result; what was tried by hand. What wasn't tested.

## Doubts

Where a reviewer should look hardest, and why.

## For next-steps

## For known-issues

Only what the user approved in step 1.

## Interface changes

If another session is waiting for this one: what it can now call, and how.
```

Be frank in _Doubts_ and in what wasn't tested: the review is aimed with them.

## 6. Finish

Delete the plan file if it has been carried out (ask first if any step is unticked). Tick what's done in `current-work.md`; the next `/start` clears it. Tell the user to go back to the orchestrator and type `/review-session report-<task>.md`, or, if this came from a handoff, to the session that's waiting.
