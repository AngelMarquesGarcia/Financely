---
name: screen
description: Builds a screen or component in angular/ from the user's sketch, spartan first, iterating on the layout before any logic. Use when the user asks for a new page, dialog or component, or shares a sketch of one.
argument-hint: '[screen or component]'
---

# Screen

What: $ARGUMENTS

The _New screen_ workflow in `docs/methodology.md`, or _New component_ if it's a component on its own. Read `angular/CLAUDE.md` and `docs/functional/frontend/style-guide.md` first.

**The design is the user's.** If there's no sketch, ask for one rather than proposing a layout. If something in it won't work, say so and let them choose. Build only what was asked: if something useful exists in `claude_design/` or `angular_old/`, mention it.

## 1. Inventory

Before building, list the pieces of the sketch and where each comes from:

| Piece | Comes from                                                                         |
| ----- | ---------------------------------------------------------------------------------- |
| …     | existing (`shared/`), spartan (which component, already added or not), or to build |

Check spartan's catalogue (spartan.ng/components) for each one before calling it "to build". Include the questions the sketch leaves open: empty, loading and error states, long names, what's clickable. Agree it with the user. If it shows figures that are worked out, search `docs/decisions.md` for what they're about first.

## 2. Layout

- Each component standalone, then the screen assembled from them.
- Sample data for now. Roles and `type-*` utilities for every colour and text.
- Look at it on the 4300 preview, in every theme, at 1920×1080 as well as at a large size. Check the console.
- **Try variants.** For each component, propose what could vary (layout, density, what's shown, emphasis) and build a few, or make it adjustable through inputs with controls on its test page. Put them side by side, with short, long and missing data. The user picks one or keeps several; delete the rest, and say in the usage doc when to use each one kept. A small component may need none. Show it with what will be around it (a form where it will open), not only on its own.
- **For a form, ask what saving does in each case** (new, edited, tentative, upcoming…) before building it.
- Show it to the user, and repeat until they like the baseline. Don't start on logic to save time: the layout decides what data it needs.

## 3. Gate: which logic?

**A component on its own** has no logic to connect: it receives data and emits events, and the calls belong to whoever uses it. Say here only what it needs that the backend doesn't have.

For a screen, stop and say which case it is, with the calls it needs:

- **Only existing endpoints:** connect it through `ElectronService`.
- **Logic of its own:** say what it needs and propose where it lives (a component, a service, the backend) and with what interface. Build it once settled. Small backend work that's linked stays here (`/backend-feature`); anything bigger goes to another session (`/handoff`).

## 4. Finish

- `/check`, with real data in the sandbox, every theme, and the states from step 1.
- Each new shared component gets its usage doc, with pitfalls, and its page under `/test/<area>` as soon as it's finished. With several components, one by one, not all at the end. Write the doc before the final check: it finds bugs.
- Screen decisions go to `current-work.md`, for the change history.
- **Remind the user to look at it on their 1080p screen.** Theirs is 4K; most users' aren't. Never as an item of _What I need from you_: there's nothing to answer.
