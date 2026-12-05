---
name: handoff
description: Hand off at the end of a session on this project. Updates the build progress, writes what was done, what is left and what was learned, and makes a local commit.
---

# Handoff

Hand the work off to the next session. Until slice 1 of the build is done, the handoff
lives in a file. After that, this skill is replaced by the portal's own.

## Steps

1. **Update the tracker,** `docs/build/progress.md`. Tick the items that are done and
   checked. Add any defect found, with the item that caused it.
2. **Run the tests** if there is code under `src/` (`npm test`, with nvm loaded). Report
   the result as it is.
3. **Rewrite** `docs/handoff/handoff.md`. Replace the previous handoff; git keeps the old
   ones. Use the three sections below, each at most ten lines.
4. **Update the docs table** in `CLAUDE.md` if a doc was added, moved or removed.
5. **Commit locally:** `git add -A`, then a commit whose message starts with `handoff:`
   and names the item ids worked on. Never push. If the commit fails, say why and leave
   the work as it is.
6. **Tell the human** in two or three lines what was handed off.

## The three sections

| Section | What it holds |
| --- | --- |
| Done | What was finished in this session, with item ids. |
| Left | What is unfinished and where it stands. Failing tests go here. Name the next item. |
| Learned | What the next session needs to know and could not find quickly. |

Lasting knowledge does not belong in "Learned". Put it in the doc where it belongs, and
point to it from here.

## The file's shape

```markdown
# Handoff

Date: YYYY-MM-DD

## Done

## Left

## Learned
```
