---
name: screen
description: Builds a screen or component in angular/ from the user's sketch, spartan first, iterating on the layout before any logic. Use when the user asks for a new page, dialog or component, or shares a sketch of one.
argument-hint: '[screen or component]'
---

# Screen

What: $ARGUMENTS

The _New screen_ workflow in `docs/methodology.md`. Read `angular/CLAUDE.md` and `docs/functional/frontend/style-guide.md` first.

**The design is the user's.** If there's no sketch, ask for one rather than proposing a layout. If something in it won't work, say so and let them choose. Build only what was asked: if something useful exists in `claude_design/` or `angular_old/`, mention it.

## 1. Inventory

Before building, list the pieces of the sketch and where each comes from:

| Piece | Comes from                                                                         |
| ----- | ---------------------------------------------------------------------------------- |
| …     | existing (`shared/`), spartan (which component, already added or not), or to build |

Check spartan's catalogue (spartan.ng/components) for each one before calling it "to build". Include the questions the sketch leaves open: empty, loading and error states, long names, what's clickable. Agree it with the user.

## 2. Layout

- Each component standalone, then the screen assembled from them.
- Sample data for now. Roles and `type-*` utilities for every colour and text.
- Look at it on the 4300 preview, in every theme, at 1920×1080 as well as at a large size. Check the console.
- When there's a choice of look, put the variants side by side on a test page and delete the discarded ones once the user chooses.
- Show it to the user, and repeat until they like the baseline. Don't start on logic to save time: the layout decides what data it needs.

## 3. Gate: which logic?

Stop and say which case it is, with the calls it needs:

- **Only existing endpoints:** connect it through `ElectronService`.
- **Logic of its own:** say what it needs and propose where it lives (a component, a service, the backend) and with what interface. Build it once settled. Small backend work that's linked stays here (`/backend-feature`); anything bigger goes to another session (`/handoff`).

## 4. Finish

- `/check`, with real data in the sandbox, every theme, and the states from step 1.
- Each new shared component gets its usage doc, with pitfalls, and its page under `/test/<area>` as soon as it's finished. With several components, one by one, not all at the end.
- Screen decisions go to `current-work.md`, for the change history.
- **Remind the user to look at it on their 1080p screen.** Theirs is 4K; most users' aren't.
