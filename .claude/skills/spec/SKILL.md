---
name: spec
description: Creates or continues the spec of a new functionality or a rework, leading the discussion until every issue is closed. Use when the user wants to define, design or rethink something before building it. Changes no code.
argument-hint: '[functionality or rework]'
---

# Spec

What: $ARGUMENTS

Steps 1 and 2 of _New functionality_ in `docs/methodology.md` (or 1 to 3 of _Rework_). It ends when nothing is left open and the user says it's closed.

**The user makes every decision.** Your part is to expand their ideas, check them against the code, propose solutions, and raise what they may have missed. No code changes in the meantime, unless they ask for a specific one.

## 1. Create the doc

Search `docs/decisions.md` for the area first: what's already been decided, and why, shouldn't be discussed again by accident.

`docs/functional/<backend|frontend|shared>/<name>.md`, in English. If there's one already, continue it.

```markdown
# <Name>

**Status:** Draft (<date>)

## The issue

What's needed and why. What happens today without it.

## How it works today

Rework only. Then what's wrong with it: the need it doesn't meet, or how it fails, with real examples.

## Design

What's been agreed so far: what the user sees, the rules, the data, the edge cases.

## Decisions

- **<Decision>** (<date>). Why. Options considered and why not.

## Open

Questions, issues and edge cases still to settle.

## Implementation overview

Which parts of the app change and how. Written with the plan.
```

For a rework, do the analysis first and agree on it before proposing anything: a solution to the wrong problem is the expensive mistake. Reproduce the failures rather than describing them from the code. This part stays as a record afterwards.

## 2. Discuss, in rounds

Each round:

1. Take the user's answers. Check them against the code and the rules (`docs/functional/backend/rules.md`) before accepting that they work.
2. Update the doc: decisions with their reason, rejected options with theirs.
3. Reply with **what's now decided**, **what's still open** (each with options, what each costs and a recommendation) and **new issues found**.

Things to go looking for: what happens on edit and on delete, not only on create; empty, huge, zero and negative values; dates across months and years; data that already exists; what else reads or writes the same thing; what happens if it fails halfway; period summaries, which almost everything affects.

- **Say the cost while it's still being decided:** complexity, storage, speed, work. Raised during the build, it's too late.
- **Integrity, not intent:** question any rule that guards against something odd but harmless, or that's expensive to check. The user tends to want every case covered.
- **Leaving something for later** is fine, but only because the user said so. Record it.

## 3. Close it

When _Open_ is empty, reread the whole doc looking for contradictions, and say what you'd still worry about. **Gate:** the user agrees it's closed. Then:

1. Propose which decisions go to `docs/decisions.md`: the ones that had a reasonable alternative and that someone might later question, not all of them. Once the user agrees, add them with the next `DEC-n`.
2. In the spec, leave those as a line with their id, without the reasons. The rest stay as they are.
3. Set the status to _Agreed (<date>)_ and suggest `/write-plan`.

From here on an agreed decision isn't changed without raising it first. If it does change, its entry is superseded by a new one, not rewritten.
