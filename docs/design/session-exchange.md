# Design: the session exchange

Status: agreed on 2026-12-04.

Part 2 of the design. It says what passes between an agent and the portal during a
session. It builds on [the records](records.md). The names and shapes of the calls are
settled in part 4, the API and MCP surface.

## A session from start to end

1. **Take the lead.** One call. The portal opens a session and answers with the briefing.
2. **Claim an item.** One call for each item the session works on.
3. **Work.** Nothing is sent to the portal while the agent works.
4. **Hand off.** One call. It records what was done, what is left and what was learned,
   marks the finished items as done, and ends the session.

An ordinary session is a lead, one or two claims and a handoff: three or four calls.

## Taking the lead

The agent names the project and says which agent it is. The portal opens a session and
returns the briefing.

In Claude Code, the lead and the handoff are the skills `/lead` and `/handoff`. The lead
also passes the Claude Code session id; [capture](capture.md) says why.

Settled while building, on 2026-12-05:

- **A session's number** is counted within its project, from 1.
- **The agent's name is free text.** An agent other than Claude Code passes no Claude Code
  session id.

### The briefing

The briefing has a fixed shape and stays about one page long.

| Section | What it holds |
| --- | --- |
| Last handoff | The most recent handoff in the project: done, left, learned, and when. |
| Retrospective | Since AP-124: one line when a retrospective is due, or when one is under way, and no line at all otherwise. [The retrospective](retrospective.md), "Due, and how an agent is told (AP-124)". Since AP-126, then the suggestions still watched, one line each, also when nothing is due: "Suggestions, their states and their figure (AP-126)". |
| Dead sessions | Each session found dead since that handoff: the item it held and its last sign of life. |
| Claims | Items held right now by other live sessions. |
| Started items | Kind and title of every item that was started and is not done. Since AP-27, built on 2026-12-06, an archived item is in neither this list nor the next. |
| Open items | Kind and title of the first open items in the project's order of open work, and a count of the rest. |

Since AP-179, a session that has a name is written with it in the last handoff, the dead
sessions and the claims, such as `session 37 "telegram answers"`:
[session names](session-names.md), "The tools".

The briefing carries titles only. The full detail of one item is fetched with a separate
call, and only when the agent needs it. Each item comes with its id. The open items shown
are the first ten. Since AP-26, built on 2026-12-06, their order is the one an order
sets: one list of work items, in which a slice has no part.
[The API](api-and-mcp.md), "The order of open work", has the rules.

The briefing carries only the last handoff. Lasting knowledge belongs in the repository's
own docs, so the portal does not become a second place to keep it.

### Several sessions at once

Taking the lead opens a session. It does not lock the project. Several sessions can be
live on one project, and each sees the others' claims in its briefing.

### A project that does not exist yet

A lead on an unknown project is refused, and the answer lists the projects that exist.
Creating a project is a separate setup action. This keeps a mistyped name from creating
a stray project.

A new project's first briefing is empty: no handoff and no items.

## Claiming and finishing items

- **Claiming a free item** begins the claim. If the session held another item, that claim
  ends.
- **Claiming a held item** is refused, and the answer says which session holds it.
- **Claiming work that is not recorded yet:** the claim call can create the item and
  claim it in one step, since agents often find work in the middle of a session.
- **Finishing an item** in the middle of a session is one call. It marks the item done and
  ends the claim. When the item is a defect, the same call carries its cause.
- **The cause of a defect must be stated** at its finish: the item that caused it, or
  "unknown" said outright. A finish that states neither is refused. Agreed on 2026-12-05.
- **Leaving an item unfinished** needs no call. The claim ends when the session claims
  something else or hands off, and the item stays started.

Settled while building, on 2026-12-05:

- **A claim on a done item is refused.** Done work is never reopened, so the refusal tells
  the agent to file a defect. Since AP-27 a claim on an archived item is refused too,
  and tells the agent to restore it first.
- **A session that claims the item it already holds** is not refused. Its claim goes on
  as it was.
- **Only the session that holds an item can finish it.**
- **A defect's cause is another item of the same project.**

Settled on 2026-12-07, with AP-25: [the API](api-and-mcp.md), "The `manage` tool, a
claim released and a cause recorded later (AP-25)", has the rules.

- **A claim can be released by hand,** by any session that has not ended, its own or
  another session's. The item stays started.
- **The cause of a done defect can be recorded later, or corrected,** to another item of
  the same project. It cannot be taken away.

## Handing off

One call with three short sections:

| Section | What it holds |
| --- | --- |
| Done | What was finished, and the items to mark as done. |
| Left | What is unfinished and where it stands. |
| Learned | What the next session needs to know that it could not find quickly. |

The handoff ends the session's claim and the session. Each section has a size limit, so
that the next briefing stays short.

Work after a handoff starts with a new lead.

Agreed on 2026-12-09, with AP-261, and not built: before it writes the three sections,
the `/handoff` skill calls `handing_off`, so that the Activity page's timeline can say
"Handing off started" while the handoff is under way. [The timeline](timeline.md), "A
session whose handoff has started", has the rules.

Agreed on 2026-12-05:

- **A section is at most 1,000 characters.** A longer one is refused, not cut.
- **A handoff marks an item done only if its session claimed it at some time.** An item
  done with no claim would have no cost, time or model, and a defect it caused could not
  be traced. The refusal tells the agent to claim the item and hand off again.
- **A defect marked done at handoff states its cause,** by the same rule as at finish.
- **An ended session is refused any later call,** and told to take the lead again.

## Dead sessions

- **Sign of life:** any call from the session, and any telemetry report for it.
- **Dead:** a session with no handoff that has been silent for a set time.
  [Capture](capture.md) sets that time.
- **No timer is needed.** Whether a session is dead is worked out from the log whenever
  the state is read.
- **Its claim** ends at the last sign of life. Its item stays started. Since AP-27 the
  item can then be archived, and the session does not get it back when it returns.
- **The next briefing names it,** with the item it held, so the new agent checks the real
  state of the code before continuing.
- **Coming back:** a session taken for dead that calls again is alive again. If its item
  is still free it gets the claim back. If another session took the item, it is told so.
  A human who leaves a session open overnight is the common case.

Agreed on 2026-12-05:

- **A call that changes nothing else** is recorded as a `session-seen` event, so that it
  counts as a sign of life.
- **A session is dead at 30 minutes of silence,** not after.
- **A claim got back begins when the session comes back.** It is a new `item-claimed`
  event, so the silent stretch belongs to no claim.
- **The briefing names a session found dead after the last handoff.** A session is found
  dead 30 minutes after its last sign of life, and that moment is the one compared.
- **A dead session is not refused.** It may claim, finish and hand off, and any of these
  makes it live again.