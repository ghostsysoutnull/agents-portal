---
name: handoff
description: Hand off at the end of a session. Records on the Agents Portal what was done, what is left and what was learned, marks the finished work items done, and ends the session.
---

# Handoff

Hand the work off to the next session. The next session starts with no memory of this
one: what you record here, and what is in the repository, is all it has.

## Steps

1. **Leave the repository readable.** Commit finished work if this repository's rules let
   you. Whatever stays uncommitted goes into "left".
2. **Write the three sections** below. Each is at most 1,000 characters; a longer one is
   refused, not cut.
3. **Call `handoff`** with your session's number, `done`, `left` and `learned`, and:
   - `itemsDone`: the work items you finished and did not call `finish` on. Each is one
     your session claimed. A defect comes with its `cause`: the id of the work item that
     introduced the fault, or `unknown`.
   - `itemsLeft`: for each unfinished work item, its id and a `text` on where it stands.
     The portal keeps it as a note on the work item, so the session that claims it later
     reads it even when this handoff is no longer the last.
4. **If the call is refused,** the line says what to fix. Fix it and call again: the
   session has not ended until the portal confirms.
5. **Tell the human** in two or three lines what was handed off.

The handoff ends the session. Work after it starts with `/lead`.

## The three sections

| Section | What it holds |
| --- | --- |
| `done` | What was finished in this session, with the ids of the work items. |
| `left` | What is unfinished and where it stands. Failing tests go here. Name the next work item. |
| `learned` | What the next session needs to know and could not find quickly. |

The next briefing carries only the last handoff. Knowledge that should last belongs in
the repository's own docs: put it there and point to it from `learned`.
