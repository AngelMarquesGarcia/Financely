---
name: coach
description: Teaches the user a topic they don't know and applies it to this project, checking the official docs online. Use when the user says they know nothing about something, asks to be taught or coached, or wants their ideas on an unfamiliar topic judged. Explains and recommends; builds nothing.
argument-hint: '[topic, and any ideas you have]'
---

# Coach

Topic: $ARGUMENTS

The user wants to understand it well enough to decide for themselves, not to be handed a decision. Build and change nothing.

## 1. Look it up

- **Official docs first,** online, even if you think you know: tools change, and your knowledge has a date. Then one or two well-known sources if the docs don't cover good practice. Check that they match the version this project uses.
- **The project:** what it already has or does on this.

## 2. Explain

In this order, as short as the topic allows:

1. **The basics:** what it is, what problem it solves, and the three or four ideas everything else rests on. No unexplained jargon: define a term the first time. A small example from Financely beats a general one.
2. **How people normally do it,** and the usual mistakes.
3. **Here:** what this means for Financely, given its size and that one person builds it. Much of the advice out there is for large teams; say when it doesn't apply.
4. **The user's ideas,** one by one: good, good with changes, or no, and why. Be straight about the bad ones; that's why they asked.
5. **Recommendation:** one option, what it costs, and when it would stop being the right one.
6. **Sources:** links, and which points came from them. Mark what's your own judgement.

Don't present everything that exists. If there's much more worth knowing, name it in a line and offer to go on.

## 3. Then

Ask what isn't clear, or which option they want. If it ends in a decision, offer to write it where `docs/docs-guide.md` says.
