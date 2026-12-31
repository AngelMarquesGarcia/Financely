---
name: note
description: Records something found mid-work (a bug, an idea, a pending task, a doubt) in the right tracking doc, so the current task can go on. Use it as soon as something comes up that isn't being dealt with right now, and when the user says "note this", "remember to" or "we'll look at it later".
argument-hint: '[what was found]'
---

# Note

What: $ARGUMENTS (if empty, what was just being discussed)

It should take a moment and not derail the task: write it down, say so in one line, carry on.

## Where

The criteria, with examples, are in `docs/docs-guide.md` (_Where does it go?_ and _Current work or next steps?_).

| It is…                                          | Goes to                                                                                                                                                         |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Linked to the current task, or to fix now       | `docs/tracking/current-work.md`                                                                                                                                 |
| A problem whose fix is postponed                | `docs/tracking/known-issues.md`, with the next free `KI-n`                                                                                                      |
| A detached task, for later                      | `docs/tracking/next-steps.md`                                                                                                                                   |
| Detached but small                              | Ask: take it now (`current-work.md`) or leave it (`next-steps.md`)                                                                                              |
| A pitfall of a shared area                      | That area's usage doc                                                                                                                                           |
| A decision on the current task, with its reason | Its spec, if it has one; otherwise `current-work.md`, _Decisions_. The ones worth explaining reach `docs/decisions.md` when the spec is agreed or in the review |
| A decision that doesn't belong to any task      | `docs/decisions.md`, if it passes its test (`docs/docs-guide.md`)                                                                                               |

**In a work session,** what's meant for known-issues or next-steps waits in `current-work.md`, under _For known-issues_ or _For next-steps_ (and a decision for `decisions.md`, under _For decisions_; create the section if it isn't there). Only the orchestrator writes to those two, also when the user says "add it to next steps": write it in `current-work.md`, and if it isn't clear that's what they meant, ask. Only if they insist does it go in the real one, with a note in the brief.

## How

- Check it isn't there already; if it is, add to that entry.
- Enough for someone to understand it in a month without this conversation: what happens, where (`file:line`), when, and the idea for the fix if there is one. Two or three lines.
- Say whether it was confirmed or is only suspected.
- `KI-n` ids are never reused: take the highest ever used, plus one. The file doesn't show it, since fixed issues are removed; git does:

  ```bash
  git log -p -- docs/tracking/known-issues.md | grep -oE 'KI-[0-9]+' | sort -t- -k2 -n -u | tail -1
  ```

If it's serious (wrong or lost data, or the current task rests on something false), noting it isn't enough: stop and tell the user.
