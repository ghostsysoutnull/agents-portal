---
name: lead
description: Take the lead at the start of a session. Opens a session on the Agents Portal and reads the briefing: the last handoff, what other sessions hold, and the open work.
---

# Lead

This repository's work is tracked on the Agents Portal. The portal records which session
worked on which work item. The next session reads from it where things stand, and cost
and time reach the right work item. Both depend on the portal knowing what you are
working on, and the steps below are how it knows.

The portal's tools are the MCP tools of the `agents-portal` server: `lead`, `claim`,
`finish`, `defect`, `finding`, `look_up` and `handoff`.

## Steps

1. **Call `lead`** with `agent` set to `Claude Code` and `claudeCodeSessionId` set to
   `${CLAUDE_SESSION_ID}`. The answer is the briefing, and its first line is your
   session's number.
2. **Keep the session's number.** Every other tool takes it as `session`. If your context
   is summarized, the number must be in the summary.
3. **Check the briefing against the repository:** `git status --short` and
   `git log --oneline -5`. If they disagree, say so before anything else. A dead session
   in the briefing fell silent while it held a work item, so that work may be half done
   and not committed.
4. **Tell the human in a few lines:** what the last handoff says was done, left and
   learned, what other sessions hold, and the work item you would take next, with its id.

## While working

- **Claim a work item before you start on it,** with `claim` and its id. For work that is
  not recorded yet, pass `kind`, `title` and `description` and the portal creates the
  work item and claims it. You hold one work item at a time: a new claim ends the one
  before.
- **A refused claim** names the session that holds the work item. Take other work, or
  tell the human.
- **Read a work item without claiming it** with `look_up`. Its notes are what earlier
  sessions left for whoever takes it next.
- **When a work item is done and checked, call `finish`.** For a defect, pass `cause`:
  the id of the work item that introduced the fault, or `unknown` when you cannot tell.
- **A fault in done work that you are not fixing now** is filed with `defect`. Done work
  is never reopened.
- **A fault that a review or a check finds in the work item you hold** is recorded with
  `finding`, once you have checked that it is real and before the work goes back to be
  fixed. Pass who found it as `foundBy`, whose work it was in as `countsAgainst`, and one
  line of `text`. Each side is `human`, `main` for the session's main agent, or a
  sub-agent's name such as `reviewer`. For a sub-agent, also pass the id Claude Code gave
  you when you started it, as `foundByRun` or `countsAgainstRun`.
- **A report that you checked and found not real** is recorded too, with `rejected` set
  to true in place of `countsAgainst`. What an agent catches in its own work is not
  recorded.
- **Put the work item's id in commit messages and pull request titles,** for example
  `AP-12: notes on work items`. It is how a faulty line of code leads back to the work
  item that caused it.
- **If a tool says your session was taken for dead,** it was silent for 30 minutes. The
  same line says whether it got its work item back. If another session took it, stop
  working on it and tell the human.
- **If the tools are missing or fail to connect,** the portal is not running or its MCP
  server is not approved. Tell the human; do not go on without it.

End the session with `/handoff`.
