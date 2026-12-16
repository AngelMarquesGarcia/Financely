---
name: docs-check
description: Checks that the project's docs are consistent and match the code (links, paths, issue ids, the IPC contract, each doc's purpose). Use before closing a session, after moving or renaming docs, and from time to time.
---

# Docs check

Checks and reports. Fix directly only what's mechanical (a broken link, a renamed path); show the user anything that changes what a doc says.

## 1. The script

```bash
node .claude/skills/docs-check/scripts/check-docs.mjs
```

From the project root. It checks:

- that links, and the paths to docs written in backticks, lead somewhere;
- that `KI-n` and `DEC-n` ids aren't repeated, and that those mentioned exist;
- that every channel in `channels.ts` is in the preload and in `API_CONTRACT.md`, and the other way round.

It skips `change_history.md`, whose old entries name files that no longer exist and aren't edited. Look at each result before fixing it: a name mentioned on purpose (a deleted doc, an idea) goes in the script's `NAMED_ON_PURPOSE` list instead.

## 2. What a script can't see

Limit it to the docs of what changed, unless the user asks for all of them:

- **True:** what the doc says is what the code does. Open the code and compare; don't judge by whether it sounds right.
- **In its place:** each doc keeps to its purpose (`docs/docs-guide.md`). The usual slips are tasks in `known-issues.md`, problems in `next-steps.md`, and the same rule explained in two docs.
- **Up to date:** fixed issues still listed, finished steps still in _Order_, spec statuses, "not built yet".
- **Reasons in one place:** a functional doc that explains at length why something was decided should cite its `DEC-n` instead.
- **Listed:** a new doc is in the README's table and in `docs-guide.md`.

## 3. Report

What was wrong and fixed; what needs the user's decision; what wasn't looked at.
