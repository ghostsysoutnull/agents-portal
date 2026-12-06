# Design: review findings

Status: agreed on 2026-12-05. The five questions the human answered are at the end.

Part 6 of the design. It says how a fault caught before a work item is done is recorded
and shown, for "Review findings" in the [scope](../scope/scope.md). It builds on
[the records](records.md), [the API and MCP surface](api-and-mcp.md) and
[the pages](pages.md), and adds to each of them.

## What a finding is

- **A fault in a work item that is not done yet,** caught by someone other than who made
  it: a reviewer, a tester, the main agent or the human.
- **It is not a defect.** A defect is a fault in done work and is a work item of its own.
  A finding is a fact about the work item it was found in.
- **A finding is a fault, or it is rejected.** The main agent checks what a reviewer or
  a tester reports. What holds is recorded as a fault. What does not hold is recorded as
  rejected, so that the record shows how often a finder is wrong. (Question 4.)
- **What an agent catches and fixes in its own work is not recorded,** as the scope says.

## What is kept about a finding

| What | Meaning |
| --- | --- |
| Work item | The work item it was found in. |
| Found by | Who caught it. |
| Counts against | Whose work the fault was in. A rejected finding has none. |
| Rejected | Whether it was checked and found not real. |
| Text | One line that says what was wrong. |
| When | When it was recorded. |

**"Found by" and "counts against" each name one of:**

- `human`;
- `main`, the main agent of the session;
- a sub-agent, by the name its definition gives it, such as `reviewer` or `developer`.

**A sub-agent's side also names its run,** by the id Claude Code gives the main agent
when it starts the sub-agent. The reports carry the same id, so the portal reads the
model and the effort from that one run, and two developers on one work item are told
apart. (Question 5.)

**The reports carry a sub-agent's real name only with one more setting,**
`OTEL_LOG_TOOL_DETAILS=1`. Without it Claude Code names every agent that a repository
defines `custom`: on 2026-12-05 the record showed all of this repository's sub-agents
so. The setting is switched on, so that every page shows the real names.
[Capture](capture.md) says what else the setting sends. A finding's name still comes
from the call, so a finding reads the same on a machine without the setting.

**Example, from AP-7:** found by `reviewer`, counts against `main`, "a measured call was
taken as a sign of life, so a dead session lost its claim and was never told". The rule
was the lead's own, so it does not count against the developer that built it.

## How a finding is recorded

- **A new kind of event, `finding-recorded`:** the work item, found by, the text, and
  counts against when it is a fault. It is recorded as done by the session, or by an API
  caller.
- **A second kind, `finding-rejected`:** the work item and the finding's number. A
  finding recorded as rejected adds both events together. A fault that is later seen to
  be wrong adds the second one alone, on a done work item too.
- **A new MCP tool, `finding`.** It takes `session`, `foundBy`, `text`, and either
  `countsAgainst` or `rejected`. It records the finding on the work item the session
  holds, and answers one line. A session that holds nothing is refused. (Question 2.)
- **A new REST address, `POST /projects/{project}/items/{item}/finding`,** with the same
  fields, and `session` if there is one. This is how a human records one.
- **It is recorded when it is found,** before the work goes back to be fixed. Its time
  then marks where the rework starts, and a session that dies does not lose it.
- **A done work item takes no finding.** The call is refused and told to file a defect.
- **A finding recorded by mistake is withdrawn by a new event,** `finding-withdrawn`.
  It is a rare change: a REST address, and an action of `manage` in slice 4. The findings
  of a work item are numbered so that one can be named.
- **Withdrawn is not rejected.** A rejected finding was reported and was wrong. A
  withdrawn one is taken as never recorded, and is counted nowhere.
- **The rows of the Quality page are not a ranking,** which the scope leaves out. They
  are ordered by name, never by a figure.

## Rework

Rework is the fixing that a fault causes. The record can tell one part of it.
(Question 3.) A rejected finding causes none.

- **A sub-agent that is sent back keeps its run.** So, for a sub-agent's run on a work
  item: what it spent after the first fault recorded since it began there is rework,
  in tokens, money and working time.
- **Not counted:** a fresh sub-agent started after the finding, such as a second reviewer
  or a new developer, and the main agent's own part. The record cannot tell those from
  first-time work.
- **So the figure is a floor,** and is shown as "rework, at least".
- **A finding made before anything was built causes no rework,** such as a gap that the
  check of the lead's rules finds before the code. (Question 1.) The one exception is a
  reviewer that is sent back to check the rules again: it is counted, as any sub-agent
  sent back is.

## Where findings are shown

| Place | What it shows |
| --- | --- |
| Item page | The work item's findings, oldest first: when, found by, the text, and counts against or "rejected". Its rework, at least. |
| Quality page, headline numbers | Faults caught. The share caught: faults caught, over faults caught plus defects found. Rework, at least. |
| Quality page, a new section "Faults caught" | One row for each "counts against", with its model and effort: faults caught, and how many each finder found. |
| Quality page, a new section "Finders" | One row for each "found by", with its model and effort: faults found, findings rejected, and the share rejected. |
| Quality page, trends | The chart of defects found shows the faults caught beside them. |
| Activity page | The feed lists a finding that was recorded, rejected or withdrawn: its work item and its session. Since AP-93, the feed's lines name their work item, also who found it, whose work it was in, and its first words. |
| `look_up` | The findings, after the notes. `claim` leaves them out, as it does the defects caused. |
| REST | `findings` and `rework` on a work item. The same figures as the Quality page on `totals`. |

A finding falls in a period of the Quality page by the time it was recorded. The
briefing does not change.

## What this changes in the other parts

Each is written into its own doc with the work item that builds it:

- **Records:** the three kinds of event, and the finding in "What the events describe".
- **API and MCP surface:** the eighth tool, the addresses, and `findings` in answers.
- **Pages:** the Item, Quality and Activity pages, as above.
- **Build guidelines:** the lead records each finding it has checked, before the work
  goes back. The closing note no longer lists the faults.

Findings of work items that were done before this was built stay in their closing notes.
There is one, on AP-7.

## The rules in full

Settled by the lead on 2026-12-05, for the build, and checked by a reviewer before any
code. "The time of a finding" is when its `finding-recorded` event was recorded. "A
fault" is a finding that is neither rejected nor withdrawn.

**What recording a finding takes**

- **`foundBy`** is needed. It is `human`, `main`, or any other text, which is taken as a
  sub-agent's name and kept as written. It is 1 to 100 characters, with no line break
  and no space at its start or end. Names are compared as written: `Main` is a
  sub-agent's name.
- **`countsAgainst`** follows the same rule.
- **Exactly one of `countsAgainst` and `rejected: true`** is given. `rejected: false` is
  taken as not given.
- **`foundByRun` and `countsAgainstRun`** may be given: a sub-agent's id, 1 to 100
  characters. Each is refused beside a side that is `human` or `main`, and
  `countsAgainstRun` beside `rejected`. An id that no run has is accepted, since reports
  can come late.
- **`text`** is needed: 1 to 500 characters with no line break.
- **The same name on both sides is accepted.** A later session's main agent may find a
  fault in what an earlier one wrote. That an agent does not record what it catches in
  its own work is the lead's rule to keep, not the portal's.

**What is refused, and when**

- **A field that is missing or of the wrong type** is refused with 400 before the sign
  of life, as every malformed body is.
- **Every other rule above** is the record's: it is refused with 400 after the sign of
  life, as a section that is too long is.
- **A done work item** refuses a new finding with 409. The line says to file a defect.
  It is refused before the finding's fields are judged, so that nobody mends a finding
  that cannot be recorded.
- **An open work item takes a finding.** A human may find a fault in what a lead wrote
  for it before anyone claims it. It has no rework.
- **Through the MCP tool,** a session that holds no work item is refused with 409, and
  told to claim first.
- **Through REST,** a session need not hold the work item, as for a note.
- **Each write is a sign of life** of the session it names, as every other write is.

**Numbers, rejecting and withdrawing**

- **The findings of a work item are numbered from 1,** in the order they were recorded.
  A withdrawn finding keeps its number.
- **`POST /projects/{project}/items/{item}/findings/{number}/reject`** adds
  `finding-rejected`. **`.../findings/{number}/withdraw`** adds `finding-withdrawn`.
  Each takes `session` if there is one, and the session need not hold the work item.
- **Both work on a done work item,** since a fault can be seen to be wrong after it.
- **They are refused** with 404 for a number that is not a whole number from 1 or that
  the work item does not have, and with 409 for a finding that is already rejected, for
  reject, or already withdrawn, for either.
- **A rejected finding** keeps its time and who found it, and counts against nobody. What
  it counted against stays in the work item's history only. Since AP-93, the feed's
  lines name their work item, the feed's entry of the fault as it was recorded keeps it
  too: the feed tells what happened.
- **A withdrawn finding** stays in the history. It is left out of `findings`, of rework
  and of every count.
- **Rejecting or withdrawing a fault changes rework from then on:** figures that were
  shown before are worked out again without it.

**The model and effort of a finding's two sides**

- **A side that names a run:** the model that spent the most tokens in that run's usage
  on the work item, and the effort that model spent the most at. It is never mixed: the
  small requests that Claude Code makes on another model inside a sub-agent's run do not
  count.
  The run is found by its id among the sub-agents' runs with usage on the work item, of
  any session. When two sessions each have a run of that id, their usage on the work
  item is read together. What the run spent after the finding is read too: a run has
  one model.
- **`main`:** from the main runs' usage on the work item, of the model requests made
  before the time of the finding. What is spent after a fault was found does not choose
  the model. The model, the effort and a tie are chosen as for a work item's row in
  `totals`, and more than one model makes it mixed.
- **No model:** `human`, a sub-agent's side that names no run, a run with no usage on
  the work item, and `main` with no such usage.
- **None of this is cut to a period.** A finding in the period reads the usage made
  before the period too.
- **"Made" is a model request's own time,** the end of the request, as usage is dated
  everywhere. A request made at the very time of the finding counts as after it.

**Rework, exactly**

- **Where it starts:** for a sub-agent's run on a work item, take the run's first model
  request on that work item. The first fault of the work item recorded after that
  request is where the run's rework starts.
- **Tokens and money:** the run's usage on the work item made from then on. A request
  made at the very time of the fault is rework, and a run whose first request was made
  at that very time began after the fault. The totals by model and effort are in the
  order of the first request of each, by the time it was made.
- **Working time:** each run's working time from its own start of rework on, inside the
  claims of its own session on the work item. The runs' times are then joined, so that
  a moment in which two of them worked is counted once.
- **A main run has none.** A sub-agent that is sent back in a later session has a new
  run there, which starts after the fault, so it has none either.
- **A report that arrives after the finding** counts by the time it was made, not by
  when it arrived.
- **Known limit:** a sub-agent that is still at work on something else when a fault is
  recorded, such as a tester running beside a reviewer, is counted too.

**In answers**

- **A work item** gains `findings`, oldest first. Each is `number`, `at`, `actor` as in
  the history, `foundBy`, `text`, and `countsAgainst` or `rejected: true`, with
  `foundByRun` and `countsAgainstRun` when it has them. It gains `rework`: `usage`, the
  totals by model and effort, and `workingMs`.
- **A finding on a work item's address also has the model of each side,** when the side
  has one: `foundByModel` and `foundByEffort`, `countsAgainstModel` and
  `countsAgainstEffort`, and `foundByMixed: true` or `countsAgainstMixed: true` when the
  side is mixed. A side with no model has none of its three. Added on 2026-12-05, with
  AP-43. The answers of the three writes leave them out.
- **A work item with no rework** has `rework` with an empty `usage` and a `workingMs`
  of 0.
- **The three writes answer** `item`, with its notes and its findings. Recording also
  answers `finding`, the one it recorded, so that a caller reads its number and does not
  work it out.
- **`totals`** gains `faultsCaught` and `findingsRejected`, each counted by the time of
  the finding, and `rework`, worked out on the whole record first and then cut to the
  period as usage and time are.
- **`totals` gains `faultsBy`,** the rows of "Faults caught": one row for each name,
  model and effort that faults count against. A row is `countsAgainst`, `model` and
  `effort` when it has them, `faultsCaught`, `mixedFindings`, and `foundBy`: a list of
  `name` and `count`.
- **`totals` gains `finders`,** the rows of "Finders": one row for each name, model and
  effort that found something. A row is `foundBy`, `model` and `effort` when it has
  them, `faultsFound`, `findingsRejected` and `mixedFindings`.
- **Both lists cover the findings recorded in the period,** and are ordered by name, then
  by model and effort.
- **The share caught and the share rejected are not in the answer.** The page works them
  out, and shows none when there is nothing to divide by.
- **The `activity` feed** gains `finding-recorded`, `finding-rejected` and
  `finding-withdrawn`, each with `item`, and `session` if one did it. The feed lists
  what happened, so a finding that is withdrawn later stays listed. A finding recorded
  as rejected is one entry, `finding-rejected`. The text is not in the feed. Since AP-93,
  the feed's lines name their work item, it is: [the API](api-and-mcp.md), "What an
  entry says of a text".
- **The `finding` tool** answers one line: the work item, the finding's number, and
  whether it is a fault or rejected.
- **`look_up`** lists the findings after the notes, one line each.

**A sub-agent that is sent back keeps its id,** so its later reports join the same run.
[Capture](capture.md), "The names of sub-agents", has how it was seen.

## The questions, answered

Answered by the human on 2026-12-05.

1. **Does a gap that the check of the lead's rules finds, before any code, count as a
   finding?** Yes. It counts against `main`, and it shows what that check is worth.
2. **Is a finding recorded with a tool of its own when it is found, or as a list on
   `finish`?** With a tool of its own. A list on `finish` has no time, so no rework could
   be told, and a session that dies would lose it.
3. **Is rework shown as the floor above, or left out of the first version?** Shown as the
   floor.
4. **Is a report that the main agent checked and found not real recorded?** Yes, as
   rejected. The lead proposed not to. The human chose to see how often a reviewer or a
   tester is wrong.

Raised by the check of the rules, and answered by the human on 2026-12-05:

5. **How does the portal learn who a sub-agent is,** when the reports name every
   sub-agent of a repository `custom`? Both ways. `OTEL_LOG_TOOL_DETAILS=1` is switched
   on, so the reports carry the real names and every page shows them. And a finding
   names the run by its id, so its model is exact. Claude Code's documentation says no
   other setting gives the names, and that with this one each report also carries its
   tool's input, cut to about 4,000 characters. The reports go to the portal on the same
   machine, which keeps none of the input.
