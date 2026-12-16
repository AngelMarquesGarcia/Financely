---
name: audit
description: Reviews the whole project, or one area, for bugs, gaps, dead code and inconsistencies, sorted by severity. Changes nothing.
argument-hint: '[area; the whole project if empty]'
disable-model-invocation: true
---

# Audit

Area: $ARGUMENTS (if empty, the whole project)

Every few features, a look at what no single task sees. Find and report; fix nothing.

## 1. Agree the scope

Say which areas will be covered and in what order, starting with what changed most since the last audit (`git log`). For the whole project it's long: go area by area and write down each one's findings as you go, so it can stop and continue.

Areas: period summaries; the rest of the backend by entity; IPC and shared types; the renderer's core; its screens; styles and themes; tests; build and scripts; docs. Leave out `angular_old/`, which is going to be deleted, and `node_modules`.

Read `docs/tracking/known-issues.md` first: what's there is already known. Mention it only if it's worse than described.

## 2. Look for

- **Bugs:** wrong results, lost data, writes that skip a rule, errors swallowed.
- **Gaps:** cases nobody handles, rules the docs state and nothing enforces, code that matters without tests.
- **Inconsistencies:** the same thing done in two ways; docs and code that disagree.
- **Excess:** dead code, duplication, needless complexity.
- **Practice:** what `electron/CLAUDE.md`, `angular/CLAUDE.md` and the docs say isn't followed.

Run the automatic part of `/check` too: warnings count.

**Confirm each finding** by reproducing it or following the code to the end. A long list of maybes costs the user more than it gives: if it can't be confirmed, mark it as suspected or leave it out.

## 3. Report

In `docs/temp/audit-<date>.md`, by severity:

- **Critical:** loses or corrupts data.
- **High:** wrong results, or a feature that fails in normal use.
- **Medium:** fails in rare cases, or makes the next changes harder.
- **Low:** tidiness.

Each with its `file:line`, what happens and when, and a suggested fix with its rough size. In the reply: the count by severity, the Critical and High ones explained, what was and wasn't covered, and any pattern behind several of them.

Then go through them with the user, who decides each: task, known issue, or drop. Record them with `/note`.
