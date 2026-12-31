---
name: commit
description: Commits the current work following the project's steps, checking first that the docs match the code. Use whenever the user asks for a commit, in any words ("commit this", "go ahead with the commit"). Never use it on your own initiative.
argument-hint: '[what to include, or the message]'
---

# Commit

Only when the user has asked for it, and only what they asked for. What to commit, if they said: $ARGUMENTS

A yes covers the commits it names: one ("yes"), some ("the first two") or every one proposed ("yes to all"). Make those without asking again, each with the steps below. Anything that wasn't on the table when they said it needs its own yes, unless they said it covers later ones too ("commit as you go"). Stop and ask if one of them turns out different from what was proposed. It never covers a push.

## 1. Docs match the code

Look at the modified files (`git status`, `git diff`) and find the docs that describe them:

- the tables in `electron/CLAUDE.md` and `angular/CLAUDE.md`;
- a search in `docs/` for the names that changed: methods, components, codes, channels, files.

If one is behind, update it and show the user what changed before committing. Docs that don't match are worse than none, because they're trusted.

## 2. Right place, right files

- **Branch:** the one the task is meant for (its brief or `current-work.md` says). If it isn't, stop and ask.
- **Already staged:** run `git diff --cached --stat` first. The user also works in GitHub Desktop, which stages files; don't sweep those in without asking.
- **Stage by name,** never `git add -A` or `git add .`. Unrelated changes go in separate commits; if a file mixes two, stage only its part. If a change isn't yours and you don't know what it is, ask.
- **Never:** `resources/personal/` (real personal data), `.env` files, credentials, or anything gitignored.
- **Tracking:** the orchestrator updates `next-steps.md` first. A work session doesn't touch it, and checks that what it found is in `current-work.md`. If this is the task's last commit, write its change history entry first (`/close`, step 3), so it goes in it, and show it to the user with the date it's under.

## 3. Message

In English, like the others in `git log`: `type: summary` in the imperative (`feat`, `fix`, `docs`, `refactor`, `test`, `build`, `chore`), about 70 characters at most. Then a few points on what and why, if the summary isn't enough. End with the attribution line the session was given.

## 4. Run it

In the background: the hook runs every test suite, which takes a few minutes. Meanwhile answer whatever else the user asked, without changing code (the tests would see it) or staging anything.

- If the hook fails, show the failing test, fix the cause and commit again. Never skip it (`--no-verify`).
- On `develop` the hook also bumps the version and adds the package files to the commit. That's expected.

## 5. Sum up

- **Committed:** the hash, the branch and what it holds.
- **Issues along the way,** or none.
- **Left uncommitted,** and why.
- **Other issues** noticed.

**Never push.** If it makes sense, ask, and wait for a clear yes to that push.
