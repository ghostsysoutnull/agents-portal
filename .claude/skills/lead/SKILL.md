---
name: lead
description: Take the lead at the start of a session on this project. Reads the last handoff and the build progress, checks the real state of the code, and reports where things stand.
---

# Lead

Take the lead on this project's work. Until slice 1 of the build is done, the handoff and
the progress live in files. After that, this skill is replaced by the portal's own.

## Steps

1. **Read** `docs/handoff/handoff.md` (the last handoff) and `docs/build/progress.md` (the
   tracker). Read nothing else yet.
2. **Check the real state:**
   - `git status --short` and `git log --oneline -5`;
   - if there is code under `src/`, run the tests with `npm test`. Load nvm first; the
     machine table in `docs/build/plan.md` says why.
3. **Compare.** If the state disagrees with the handoff, say so before anything else. Signs
   are changes that were not committed, or failing tests that the handoff calls passing.
   The previous session may have ended without a handoff.
4. **Report in a few lines:** what was done last, what is left, what was learned, and the
   next open item in the tracker, with its id.
5. **Wait for the human's go-ahead** before changing anything.

## While working

- Read a design doc only when the item at hand needs it. `CLAUDE.md` is the index.
- Follow `docs/build/guidelines.md` for who writes the code, the tests, the commits and
  the review.
- Put the item's id in commit messages, for example `S1-03: notes on items`.
- Tick an item in the tracker only when it is done and checked.
- Something wrong in an item that was already ticked is a defect. Add it to the tracker's
  defects table with the item that caused it.

End the session with `/handoff`.
