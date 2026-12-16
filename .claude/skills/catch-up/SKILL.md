---
name: catch-up
description: Sums up where the work stands after a break, without changing anything. Use when the user has been away and needs context again ("where were we?", "remind me", "what was I doing?", "recap").
---

# Catch up

The user has been away, maybe for days, and needs the thread back in under a minute. Change nothing.

## Gather

- `docs/tracking/current-work.md` (or `docs/temp/current-work-<topic>.md`, if this session uses one).
- `git status`, `git diff --stat`, the current branch and its latest commits.
- This conversation, including its summary if it was compacted.
- The plan, if there is one (`docs/temp/*-plan.md`).
- In the orchestrator, also _Order_ in `docs/tracking/next-steps.md` and the briefs and reports in `docs/temp/`.

Where they disagree about the state of the work, trust the files and git over the conversation, and mention it.

## Is this the right conversation?

Every session sees the same files and the same git state, so they say what's being worked on in the project, not in this conversation. Compare them with what this one has done.

**They match** (or this is the orchestrator, which reviews others' work): go straight to the answer and say nothing about it.

**They don't match** (a new conversation, or one that was on something else): the user may have opened the wrong one. Look for the right one:

1. List the user's other sessions (`mcp__ccd_session_mgmt__list_sessions`; load it with ToolSearch if it's deferred). Keep those whose folder is this project, or the one above it.
2. Judge by title and last activity. Titles are generated and often misleading, so confirm by searching the transcripts (`search_session_transcripts`) for something only that work would mention: the brief's name, a file just created.
3. One or two searches are enough. If nothing clearly matches, or the tools aren't there, say it wasn't found rather than guessing.

Then open the answer with:

> **This conversation wasn't working on these changes.** It was on X (or: it's new, with no work of its own).
> The work in progress, from `current-work.md` and git, is Y.
> It looks like ["Title"](#sessionId) is the one handling it (last active …).

If this conversation left something of its own unfinished, add it in a line or two. The rest of the answer is about the work in progress.

## Answer

About one screen, with plain words rather than names the user would have to remember:

1. **What we're doing and why**, in two or three lines.
2. **Done so far**, as results rather than steps.
3. **Problems found**, and how each ended or whether it's still open.
4. **Where we stopped:** the exact point, what's uncommitted, and anything still running.
5. **Next:** the next two or three steps.
6. **What I need from you:** questions left unanswered, repeated in full, since the user won't scroll up to find them.

If something on disk is ahead of `current-work.md`, offer to update it, unless another conversation is handling that work.
