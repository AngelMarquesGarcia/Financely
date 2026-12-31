---
name: close
description: Closes a work session. Goes through what's still open, writes the change history entry, offers to commit and writes the report for the orchestrator.
disable-model-invocation: true
---

# Close the session

**First, check that this is the conversation that did the work:** `current-work.md` and the uncommitted changes must be what was done here. If they aren't, stop and say so. A report written from the wrong conversation would be made up; `/catch-up` finds the right one.

Afterwards this conversation is gone for practical purposes: whatever isn't in the docs, the commits or the report is lost.

**It's the last thing in the conversation.** The user shouldn't have to write anything after it, unless the task is reopened later. So the report comes only once nothing is open, and it's final: it isn't edited afterwards, except by the task's next part (step 5).

- **Something is open** (something left of the task without a decision, a failing check, a commit not answered): say so explicitly, first thing in the answer (**"Can't close yet"** and the list), ask what's needed, and stop. Don't write the report. When the user answers, go on from there.
- **Nothing is open:** do every step and finish as in step 6.

In the orchestrator there's no report to write: check that everything that matters is in the docs, offer to commit them, and stop.

## 1. What's still open

Read `docs/tracking/current-work.md` (or the one this session uses), `git status` and the brief's _Done when_. What's left to do in this task is open: list it and, for each, recommend one: finish it now, leave it for later, or drop it. **The user decides each one.**

**What's meant for next-steps, known-issues or `decisions.md` isn't open:** gather it in `current-work.md` (_For next-steps_, _For known-issues_, _For decisions_), with a recommendation, without asking. The user decides those once, with the orchestrator, in the review.

**Read back every message of the user,** so nothing they asked for or said is dropped. Don't trust memory: a long conversation gets summarised, but its saved transcript is whole.

```bash
node .claude/skills/close/scripts/user-messages.mjs
```

Check that the first message is this session's; if it isn't, pass the right file. If the output is cut, save it to the scratchpad and read it in parts. For each request, idea, "for now" or "later" in them, make sure it's done, or written where the orchestrator will find it (`current-work.md`, _For next-steps_, _For known-issues_ or _For decisions_; a decision or a usage doc isn't enough). List the ones that weren't. It doesn't cover what only Claude said: add what you remember.

Check also that each entry under _Decisions_ is in the doc it belongs to: what's true now, in the functional doc; why, in `docs/decisions.md` if someone might later question it. Put those under _For decisions_, main or minor, and leave the trivial ones out. If the task had a spec, its status too (_Implemented_, if it's all built).

## 2. Check

`/check` if code changed since its last run, and `/docs-check`. Fix what they find, or add it to the list above.

## 3. Change history

Add an entry at the end of `docs/tracking/change_history.md`, following its header: in Spanish, append-only, one per unit of work.

- Under today's date (`## DD/MM/YYYY`), or under the last heading if it's already today's.
- What was done and how it came about: what changed along the way matters more than the list of files, since it will be the source for the report. Cite the decisions by id (`DEC-n`) instead of repeating their reasons.
- Minor work gets one line.

Don't run prettier on this file: it would reformat old entries.

Show the entry to the user before committing, with the date it's under.

## 4. Commit

The change history entry goes in it, so it's always written first. Offer it, and use `/commit` if the user agrees. Wait for the answer and for the commit to finish before the report. If they don't want it, the report says what's uncommitted.

## 5. Report

Only with everything above closed. Write it once, complete: nothing in it may be waiting for an answer.

**One report per task.** If the task has parts and there's already a report that hasn't been reviewed, add this part's at its end, under `# Part n: <name>`, instead of creating another file. Correct in the earlier ones only what this part settled.

`docs/temp/report-<task>.md`, for a reader who wasn't here:

```markdown
# Report: <task>

Date, brief, branch, commits.

## Done

Each point of the brief's _Done when_, and how it was checked.

## Decisions

Those taken during the work, with their reason. First, any that differs from the brief. Say which ones are proposed for `decisions.md`, main or minor.

## Tested

What was run and its result; what was tried by hand. What wasn't tested.

## Doubts

Where a reviewer should look hardest, and why.

## For next-steps

## For known-issues

Everything gathered in `current-work.md`, each with a recommendation. The orchestrator goes through them with the user.

## The workflow

What didn't work as expected in the methodology or the skills, what worked well, and a suggestion for each.

## Interface changes

If another session is waiting for this one: what it can now call, and how.
```

Be frank in _Doubts_ and in what wasn't tested: the review is aimed with them.

## 6. Finish

Delete the plan file if it has been carried out (ask first if any step is unticked). Tick what's done in `current-work.md`, and in the brief's _Parts_ if it has them. Don't clear `current-work.md`: the orchestrator does, once it has moved what's in it. The last message asks nothing. Its _What I need from you_ is only: "Nothing in this session. Go to the orchestrator and type `/review-session report-<task>.md`", or, if this came from a handoff, to go back to the session that's waiting.
