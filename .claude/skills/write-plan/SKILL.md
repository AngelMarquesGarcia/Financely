---
name: write-plan
description: Writes the implementation plan of an agreed spec, as a file that survives between sessions. Use once a spec is closed and before any code is written, or when the user asks for the plan of a task.
argument-hint: '[spec or task]'
---

# Write the plan

For: $ARGUMENTS

Step 3 of _New functionality_ in `docs/methodology.md`. The spec says what and why; the plan says how, in which order. Write no code yet.

Check the spec's status. If it isn't _Agreed_, or _Open_ still has something, say so first: planning on top of an open question means planning twice.

## 1. Look at the code

Read the files that will change and whoever uses them. A plan written from memory misses the callers. If the code contradicts the spec, stop and tell the user.

## 2. Write `docs/temp/<feature>-plan.md`

```markdown
# Plan: <feature>

Spec: `docs/functional/…`. Branch: `…`. Date.

## Steps

- [ ] **1. <Step>.** Files, and what changes in each. Tests. Docs.
- [ ] **2. …**

## Risks

What could go wrong, and how we'd notice.

## Try by hand

The steps the user will follow at the end to see it working.
```

- **Each step leaves the app working** and its tests passing, so the work can stop, be committed or change session after any of them.
- **Order:** backend before frontend, following `/backend-feature`. Put first whatever is most likely to prove the plan wrong.
- **Docs and tests go inside the step** that needs them, not in a last one that gets skipped.
- Enough detail to execute it in another session. No finished code.

## 3. Overview in the spec

Fill in _Implementation overview_: which parts of the app change and how, in a few lines. The plan gets deleted; this stays.

## 4. Gate

Give the user the steps in a line each, the risks, and anything that involved a choice. **Wait for their approval before building.** While executing, tick each step as it's finished: the next `/start` picks up at the first one unticked.
