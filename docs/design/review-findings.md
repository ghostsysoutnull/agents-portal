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
  Since AP-56, on 2026-12-06, a finding has a third outcome, for later: "A finding for
  later (AP-56)" below.
- **What an agent catches and fixes in its own work is not recorded,** as the scope says.

## What is kept about a finding

| What | Meaning |
| --- | --- |
| Work item | The work item it was found in. |
| Found by | Who caught it. |
| Counts against | Whose work the fault was in. A rejected finding has none. Since AP-56, a finding for later has none either. |
| Rejected | Whether it was checked and found not real. |
| For later | The work item the remark concerns, for a finding that is true and belongs to later work. Since AP-56. |
| Text | One line that says what was wrong. |
| When | When it was recorded. |
| Kind of fault | The kind a retrospective sorted it under, or none. A fault and a rejected finding have one; a finding for later and a withdrawn one never do. Only the retrospective reads it: a finding's answer and the Item page do not show it. Since AP-125: [the retrospective](retrospective.md), "Kinds of fault, and findings sorted into them (AP-125)". |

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
  caller. Since AP-56, `forLater` when it is for later.
- **A second kind, `finding-rejected`:** the work item and the finding's number. A
  finding recorded as rejected adds both events together. A fault that is later seen to
  be wrong adds the second one alone, on a done work item too.
- **A new MCP tool, `finding`.** It takes `session`, `foundBy`, `text`, and either
  `countsAgainst` or `rejected`. It records the finding on the work item the session
  holds, and answers one line. A session that holds nothing is refused. (Question 2.)
  Since AP-56 it takes `forLater` in place of both, for a finding for later.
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
  are ordered by name, never by a figure. Since AP-55 the rows of "Faults by work item"
  are ordered by time, which is no figure of a row either.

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
| Item page | The work item's findings, oldest first: when, found by, the text, and counts against or "rejected". Its rework, at least. Since AP-56, or "for later" with the work item it concerns. |
| Quality page, headline numbers | Faults caught. The share caught: faults caught, over faults caught plus defects found. Rework, at least. Since AP-20, faults caught is one of the page's figures, and the share caught and the rework are two of the lines under them. |
| Quality page, a new section "Faults caught" | One row for each "counts against", with its model and effort: faults caught, and how many each finder found. |
| Quality page, a new section "Finders" | One row for each "found by", with its model and effort: faults found, findings rejected, and the share rejected. Since AP-20, the page's column for the faults found is headed "Faults caught". Since AP-56, findings for later too, which count as right in the share rejected. |
| Quality page, a new section "Faults by work item" | Since AP-55: one row for each work item with a fault or a rejected finding in the period, in the order the work items were marked done: the faults against each name, and the findings rejected. "Faults by work item (AP-55)" below. |
| Quality page, trends | The chart of defects found shows the faults caught beside them. Since AP-38, each week of `totals` has `faultsCaught` beside `defectsFound`. |
| Activity page | The feed lists a finding that was recorded, rejected or withdrawn: its work item and its session. Since AP-93, the feed's lines name their work item, also who found it, whose work it was in, and its first words. Since AP-56, a finding for later names the work item it concerns in place of whose work it was in. |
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
fault" is a finding that is neither rejected nor withdrawn. Since AP-56, nor for later.

**What recording a finding takes**

- **`foundBy`** is needed. It is `human`, `main`, or any other text, which is taken as a
  sub-agent's name and kept as written. It is 1 to 100 characters, with no line break
  and no space at its start or end. Names are compared as written: `Main` is a
  sub-agent's name.
- **`countsAgainst`** follows the same rule.
- **Exactly one of `countsAgainst` and `rejected: true`** is given. `rejected: false` is
  taken as not given.
  Since AP-56, exactly one of the three: these two and `forLater`.
- **`foundByRun` and `countsAgainstRun`** may be given: a sub-agent's id, 1 to 100
  characters. Each is refused beside a side that is `human` or `main`, and
  `countsAgainstRun` beside `rejected`. An id that no run has is accepted, since reports
  can come late. Since AP-56, `countsAgainstRun` is refused beside `forLater` too.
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
  Since AP-56 a finding for later has `forLater` in place of both.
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
  Since AP-56 a row also has `findingsForLater`.
- **Both lists cover the findings recorded in the period,** and are ordered by name, then
  by model and effort. "The figures on `totals`, exactly (AP-44)" below settles each of
  the five.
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
  Since AP-56, or that it is for later, with the work item it was noted on.
- **`look_up`** lists the findings after the notes, one line each.

**The figures on `totals`, exactly (AP-44)**

Added on 2026-12-06, with AP-44. "In answers" above says what `totals` gains:
`faultsCaught`, `findingsRejected`, `rework`, `faultsBy` and `finders`. This block
settles what that leaves open. `GET .../totals` takes what it took and refuses what it
refused, and still answers 200. All five keys are in every answer. No page showed them
until the Quality page, AP-20, which shows them since 2026-12-06, but for
`findingsRejected` of the whole period: [the pages](pages.md), "The Quality page,
exactly". Since AP-55 the last row of "Faults by work item" shows that sum too, when
the section has a row.

*Where the keys are*

- **`faultsCaught`, `findingsRejected` and `rework`** come after `overhead` and before
  `rows`, in that order. **`faultsBy` and `finders`** come after `defects`, in that
  order. They were the last two keys until AP-38, which puts `weeks` after them. Since
  AP-55, `faultsByItem` stands between `finders` and `weeks`.
- **The order of the keys inside a row is not part of the rule,** here and in the rows
  of `agents` and `defects`. No test pins it.
- **The log is still read once for an answer.** The rework of each work item and the
  models of each finding are worked out from the one reading of the log that the answer
  already has, not from a new read for each work item.

*Which findings are counted*

- **The findings of every work item of the project,** whatever its status: open,
  started, done or archived. [The API](api-and-mcp.md), "Archiving a work item", has it
  for the archived: their findings stay findings.
- **Each finding is taken as the log tells it at the time of the answer.** A withdrawn
  finding is in none of the five figures. A fault that was rejected later is a rejected
  finding, and a finding recorded as rejected is one too.
- **A finding is in the period when it was recorded in it:** its `at`, the time of
  `finding-recorded`. What was recorded at the very time of `from` is in. When it was
  rejected or withdrawn plays no part: a fault recorded before the period and rejected
  in it is in no figure of the period, and a fault recorded in the period and rejected
  after it, which cannot be later than the answer, is a rejected finding of the period.
- **`faultsCaught`** counts the findings in the period that are faults.
  **`findingsRejected`** counts those that are rejected. Each finding in the period is
  in one of the two. Since AP-56, a finding for later is in neither.

*`rework`*

- **It is `usage` and `workingMs`,** as on a work item. With no rework, `usage` is empty
  and `workingMs` is 0.
- **Each work item's rework is worked out on the whole record first,** as "Rework,
  exactly" above says, for every work item of the project, the archived included. Where
  a run's rework starts does not depend on the period: a fault recorded before the
  period starts rework that goes on in it.
- **`usage`** is the rework usage of all the work items that was made in the period,
  `from` included, as totals by model and effort. The totals are in the order of the
  first request of each among those, by the time it was made: a request of rework from
  before the period plays no part in the order. Two totals whose first requests in the
  period were made at the same moment are ordered by model, then by effort, as text, a
  total with no effort first.
- **That tie is settled otherwise than on a work item,** whose own `rework` leaves two
  such totals in the order of its runs. So with one reworked work item and no period,
  `rework` here is that work item's `rework`, but for the order of two totals first
  asked at the same moment.
- **`workingMs`** is, for each work item, its rework's working time from `from` on, with
  a moment in which two of its runs reworked counted once, as on the work item. These
  are then added up over the work items. So a moment in which two work items were
  reworked counts twice, as `time.workingMs` adds the sessions up.
- **With no period, `rework` is the rework of every work item added up:** each
  `workingMs` added, and the usage totalled together.

*`faultsBy`: whose work the faults were in*

- **The rows hold the faults in the period,** and no rejected finding. Each fault is in
  one row. A row holds the faults that count against one name, compared exactly, on one
  model and one effort.
- **The model and effort of a fault** are those of its "counts against" side, as a work
  item's own address answers them in `countsAgainstModel` and `countsAgainstEffort`:
  "The model and effort of a finding's two sides" above, which is not cut to the period.
  A side with no model is in a row with no model and no effort. A mixed side is in the
  row of the model it has.
- **A row** is `countsAgainst`; `model` and `effort` when it has them; `faultsCaught`,
  how many faults it holds; `mixedFindings`, how many of them have a mixed "counts
  against" side, 0 when none; and `foundBy`.
- **`foundBy`** is a list with one entry for each name that found a fault of the row:
  `name` and `count`, how many of the row's faults that name found. The finder's model
  does not split an entry. The names are compared exactly, and the entries are ordered
  by name, as text is ordered below: `Reviewer` before `developer`. Their counts add up
  to the row's `faultsCaught`.
- **The rows' `faultsCaught` add up to the headline `faultsCaught`.**

*`finders`: who found things*

- **The rows hold every finding in the period,** faults and rejected findings, and since
  AP-56 the findings for later. Each is in one row. A row holds the findings found by one name, compared exactly, on one model
  and one effort: those of the "found by" side, `foundByModel` and `foundByEffort` on a
  work item's own address.
- **A row** is `foundBy`; `model` and `effort` when it has them; `faultsFound`, how many
  of its findings are faults; `findingsRejected`, how many are rejected; and
  `mixedFindings`, how many of all its findings have a mixed "found by" side. Each count
  is 0 when it counts nothing. Since AP-56 a row also has `findingsForLater`, how many
  of its findings are for later.
- **The rows' `faultsFound` add up to the headline `faultsCaught`,** and their
  `findingsRejected` to the headline `findingsRejected`.

*The order of both lists*

- **By name, then by model, then by effort.** A row with no model comes before the rows
  of its name that have one, and a row with no effort before those of its name and model
  that have one. Text is ordered by the codes of its characters, as JavaScript's `<`
  orders two strings, so `Reviewer` comes before `developer`.
- **A name is text as any other, and none is ranked first:** a row of `developer` comes
  before a row of `human`, and that before a row of `main`. It is not the order of the
  rows of `agents`, which puts the main agent first. Only the model and the effort are
  ordered as there.

*Tests of the record (AP-44)*

They are in a new file, `test/record/finding-totals.test.ts`, with the helpers of
`test/record/rework.test.ts` copied in: `recordWithTaskHeld`, `request`, `recordFault`
and the constants. A fault is rejected with `record.findings.reject` and withdrawn with
`record.findings.withdraw`, and a work item is archived with
`record.archive.archiveWorkItem`. Those helpers lack two things, which the new file writes
itself: a second project, made with `record.projects.create`, with a work item and a
finding of its own; and session 2 holding the second task, AP-2, with a sub-agent of
its own.

For the two counts:

- no finding: both counts are 0, `rework` has an empty `usage` and a `workingMs` of 0,
  and both lists are empty;
- a fault: `faultsCaught` of 1; a finding recorded as rejected: `findingsRejected` of 1;
- a fault rejected later: `findingsRejected` of 1 and `faultsCaught` of 0;
- a withdrawn fault, and a withdrawn rejected finding: in neither count and in no row;
- the findings of two work items add up, and those of a done work item and of an
  archived one are counted;
- the period: a fault recorded before it is not counted; one recorded at the very time
  of `from` is; a fault recorded before it and rejected in it is in neither count; and a
  fault recorded in it and rejected later is a rejected finding of it;
- a work item with a finding from before the period and two faults in it, of which one
  is rejected and one withdrawn in the period: one finding rejected and no fault
  caught, as the numbers of findings are those of the whole record;
- another project's finding is in no figure of this one.

For `rework`:

- one work item with rework: the same `usage` and `workingMs` as its own rework;
- two work items with rework at the same moment, in two sessions: the usage totalled
  together, and the two working times added;
- the period: rework begun by a fault from before it has only the requests made in it,
  a request made at the very time of `from` included, and only the working time from
  `from` on;
- two totals: in the order of their first requests; when those were made at the same
  moment, by model, then by effort, with the reports given in another order; and a
  total with no effort before one of its model with an effort;
- the period: two totals are in the order of their first requests in the period,
  though the later one has rework from before it;
- a withdrawn fault, and a fault rejected later, leave no rework;
- the rework of a work item that was archived after it is counted.

For `faultsBy`:

- one fault of a side that names no run: one row with `countsAgainst`, `faultsCaught` of
  1, `mixedFindings` of 0, `foundBy` with one entry, and no `model` or `effort`;
- a fault that names its run: the row has the run's model and effort;
- two faults against one name, found by two names: one row, `faultsCaught` of 2, and two
  entries in `foundBy`, ordered by name; two faults found by one name: one entry with a
  `count` of 2; and the finders `developer` and `Reviewer` of one row: two entries,
  `Reviewer` first;
- one name on two models: two rows; and on one model at two efforts: two rows;
- a fault against `main` whose main runs used two models: the row of the model with
  more tokens, with `mixedFindings` of 1;
- a rejected finding: in no row;
- two names that differ by a capital letter: two rows;
- the order: `Reviewer` before `developer`, `developer` before `main`, a row with no
  model before one with a model, and a row with no effort before one with an effort;
- the period: a fault recorded before it is in no row; and a fault against `main`
  recorded in it has its model, though the usage that chooses it was made before it;
- the rows' `faultsCaught` add up to the headline's.

For `finders`:

- one fault: one row with `foundBy`, `faultsFound` of 1, `findingsRejected` of 0 and
  `mixedFindings` of 0;
- a rejected finding: `faultsFound` of 0 and `findingsRejected` of 1;
- a finder that names its run: the row has the run's model and effort; and `human`: no
  model;
- `main` as the finder, with main runs on two models: `mixedFindings` of 1, for a fault
  and for a rejected finding alike;
- one name on two models: two rows, ordered by model;
- two names that differ by a capital letter: two rows, the capital first; and `human`
  before `main`;
- the period: a finding recorded before it is in no row; and a finding by `main`
  recorded in it has its model, though the usage that chooses it was made before it;
- the rows' `faultsFound` and `findingsRejected` add up to the headline's two counts.

For the address, in `test/api/totals.test.ts`: the five keys are in the answer of a
project with no work, with the values of the first case above; and for a project with a
fault and a rejected finding, the two counts, one row of `faultsBy` and the rows of
`finders`, with each key of a row and its value. One test reads the order of the
answer's keys: `overhead`, `faultsCaught`, `findingsRejected`, `rework`, `rows`,
`agents`, `defects`, `faultsBy`, `finders`.

Two older tests break with the five keys. In `test/record/totals.test.ts`, the test
that compares the whole answer of a project with no work gains them. In
`test/api/totals.test.ts`, the test "the totals answer with a row for the main agent
and a row for the defect, after the rows" reads the last three keys as `rows`, `agents`
and `defects`: they are now followed by `faultsBy` and `finders`.

**A finding for later (AP-56)**

Added on 2026-12-06, with AP-56, at the human's word. Until then a finding was a fault
or was rejected, so a reviewer's remark that was true and belonged to later work was
filed as rejected, which counted against the reviewer, or was left out of the record.
Where this block differs from a rule above, this block holds.

*What it is*

- **A finding now has one of three outcomes:** a fault, rejected, or for later.
- **A finding for later** is a remark that the main agent checked and found true, and
  that is about work another work item holds. It is no fault in the work item it was
  found in: it counts against nobody, and it causes no rework.
- **It names the work item it concerns,** and the portal adds a note to that work item,
  so that whoever takes it next reads the remark with its notes.
- **"A fault"** stays a finding that counts against someone: one that is neither
  rejected, nor for later, nor withdrawn.

*What recording one takes*

- **`forLater`** is a new field of the `finding` tool and of
  `POST /projects/{project}/items/{item}/finding`: the id of the work item the remark
  concerns, as text.
- **Exactly one of `countsAgainst`, `rejected: true` and `forLater`** is given.
- **`foundBy`, `foundByRun` and `text`** are as for any finding. `countsAgainstRun` is
  refused beside `forLater`.
- **The work item it concerns** is a work item of the same project that is open or
  started, and is not the work item the finding is recorded on. Its id is compared
  exactly: `ap-33` and `AP-33 ` are not AP-33.
- **`rejected: false` beside `forLater`** is taken as not given, as beside
  `countsAgainst`.
- **The tool's words.** Its description: "Record a finding on the work item you hold: a
  fault, or with rejected, a report checked and found not real, or with forLater, a true
  remark about later work." Its field `forLater`: "For a remark that is true and about
  later work: the id of the work item it concerns, which gets it as a note". The other
  fields keep their words.

*What is refused, and when*

- **`forLater` of the wrong type** is refused with 400 before the sign of life, as any
  field is.
- **Each refusal below** is the record's: 400, after the sign of life, with the line
  `The finding's "<field>" does not fit: <problem>. Fix it and record the finding
  again.` Nothing is recorded: no `finding-recorded` and no `note-added`.
- **They come in this order,** which is the order before AP-56 with the new cases in
  it, and the first that applies is the one answered:

  | Step | Case | Field | Problem |
  | --- | --- | --- | --- |
  | 1 | A field outside its limits, as before, in the order `foundBy`, `countsAgainst`, `foundByRun`, `countsAgainstRun`, `text`, then `forLater` when it is the empty text | that field | As before, and for `forLater` "it is empty". |
  | 2 | `countsAgainst` and `rejected: true` | `countsAgainst` | As before AP-56. |
  | 3 | `countsAgainst` and `forLater` | `forLater` | "a finding for later counts against nobody, so give countsAgainst or forLater, not both" |
  | 4 | `rejected: true` and `forLater` | `forLater` | "a finding is rejected or is for later, so give rejected or forLater, not both" |
  | 5 | None of the three | `countsAgainst` | "a fault counts against someone, so give countsAgainst, or rejected for a finding that is not real, or forLater for a remark about later work" |
  | 6 | `foundByRun` beside `human` or `main` | `foundByRun` | As before. |
  | 7 | `countsAgainstRun` beside `human` or `main`, or beside `rejected: true` | `countsAgainstRun` | As before. |
  | 8 | `countsAgainstRun` and `forLater` | `countsAgainstRun` | "a finding for later counts against nobody, so it names no run" |
  | 9 | `forLater` is not the id of a work item of the project, an id of another project too | `forLater` | "there is no work item XX-9 in the project AP", with the text as it was given and the project's key |
  | 10 | `forLater` is the work item of the finding | `forLater` | "AP-50 is the work item this finding is on, so name the work item the remark is about" |
  | 11 | `forLater` is done | `forLater` | "AP-12 is done, so name a work item that is open or started, or file a defect for what is wrong in AP-12" |
  | 12 | `forLater` is archived | `forLater` | "AP-12 is archived, so name a work item that is open or started" |

- **So** `foundBy: main` with `foundByRun`, `countsAgainst` and `rejected: true` is
  answered at `countsAgainst`, as today, and `foundBy: main` with `foundByRun` and a
  `forLater` that names no work item is answered at `foundByRun`.
- **The line for none of the three changes,** by the words on `forLater`. No test pinned
  the older line.
- **A done work item, and an archived one, still refuse a finding of any outcome** on
  themselves, with 409, before any of these steps, whatever `forLater` holds.
- **Through the MCP tool** nothing else changes: the session must hold the work item the
  finding is on, not the one it concerns.

*What is recorded*

- **Two events, together or not at all:** `finding-recorded` on the work item of the
  finding, with `forLater` in its details beside `item`, `foundBy`, `text` and
  `foundByRun` when given; then `note-added` on the work item it concerns. Both are done
  by the same session, or by an API caller. They are two events of one moment, as the
  two of a finding recorded as rejected are: each has the clock's time when it is
  added. When the second cannot be added, the first is not kept.
- **The note's text** is one line: "A remark for later, found by reviewer on AP-50,
  Slices in the record: The Slice page will need the epic's title." It is `foundBy` as
  given, the id of the finding's work item, that work item's title at the time of the
  call as it is, a colon, and the finding's `text` as given. A title from before AP-46
  that holds a line break makes a note of more than one line.
- **The note is a note as any other:** it is in the notes of the work item on its
  address, in `look_up` and `claim`, on its Item page, in the search, in its history and
  in the feed, with no rule of its own. Nothing marks it as the portal's.
- **No `finding-rejected` is added with it,** as it is with a finding recorded as
  rejected.

*Rejecting and withdrawing one*

- **A finding for later can be rejected later,** when the remark is seen to be wrong, and
  withdrawn, when it was recorded by mistake, with the two addresses as they are. A
  rejected one is rejected as any: it has `rejected: true` and no `forLater`. A
  withdrawn one is counted nowhere.
- **The note stays in both cases.** Notes are not taken back. Who rejects or withdraws
  the finding adds a note to the work item it concerned, by hand, that says so. The
  lead skill says it too.
- **A fault is not turned into a finding for later,** nor the other way round: the
  finding is withdrawn and recorded again.

*In answers*

- **A finding** on a work item's address, in the answers of the three writes and in
  `finding` of the recording has `forLater`, the id, when it is for later. It then has
  neither `countsAgainst` nor `rejected`, and no model of a "counts against" side.
- **Its "found by" side has its model** as any finding's has.
- **`look_up`** writes it as "3 for later, found by reviewer, for AP-33: The Slice page
  will need the epic's title." `claim` leaves the findings out, as before.
- **The `finding` tool** answers "Recorded finding 3 on AP-50: for later, noted on
  AP-33."

*Every figure and place that reads findings*

| Place | A finding for later |
| --- | --- |
| `rework` of a work item and of `totals` | Starts none: it is no fault. |
| `faultsCaught` of `totals`, and of each entry of `weeks` | Not counted. |
| `findingsRejected` of `totals` | Not counted. `totals` gains no key for the findings for later of the period: their count is the sum over `finders`. |
| `faultsBy` of `totals` | In no row. |
| `finders` of `totals` | Counted in the row of its finder, model and effort, in a new key `findingsForLater`, which every row has, 0 for none. A finder with nothing but findings for later has a row, with `faultsFound` and `findingsRejected` of 0. `mixedFindings` counts it as any finding of the row. It falls in a period by the time it was recorded. |
| Quality page, the figures and the five lines | Not counted: "faults caught" and "Caught in review" are of faults. |
| Quality page, Finders | A new column "For later", after "Findings rejected", with `findingsForLater`. "Share rejected" is now `findingsRejected` over `faultsFound` plus `findingsForLater` plus `findingsRejected`: a finder is right when it finds a fault or a remark for later. |
| Quality page, Faults caught, and Trends | Not in them. |
| Item page, the figure "faults found" | Not counted. |
| Item page, Findings, the table | In "Counts against" it reads "for later: " as muted words, then the id of the work item it concerns, linked to its Item page. |
| Item page, Findings, the tally | After "rejected" in the first half: "for later 2", as muted words and no mark, left out with none: "Counts against: main 12, developer 4, rejected 1, for later 2." "rejected" counts the rejected findings only. With findings for later only, the half reads "Counts against: for later 2." "Found by" counts it as any finding. |
| Item page, History, and the feed's sentence | "recorded a finding", as for a fault: it is one `finding-recorded` event, and joins a run of them. One that is rejected later has two lines, "recorded a finding" and "rejected a finding", as a fault that is rejected later has. |
| The `activity` feed | One entry, `finding-recorded`, with `text`, `foundBy` and `forLater`, and no `countsAgainst`. The entry of its note follows as any note's. When it is rejected or withdrawn later, that is one more entry, and the first keeps its `forLater`: the feed tells what happened. A finding recorded as rejected, which has neither `countsAgainst` nor `forLater`, is still the one entry `finding-rejected`. |
| Activity page, what an entry says of a text | "found by reviewer, for AP-33:", then the excerpt of `text`. The id is text and no link, as every word of that line is. |
| The search | Findings are not searched, as before. The note is, as a note. |
| Notes | The note of a finding for later is the fourth way a note reaches the portal, beside the handoff, the finish and `manage`. |
| The briefing, `claim`, the Project page, and the messages to Telegram | They show no findings, as before. |
| The Slice and Epic pages' "faults caught, and rework, at least" | Not built yet, in [epics and slices](epics-and-slices.md). The work item that builds them leaves a finding for later out of the faults, and it starts no rework there either. |

*Tests of the record (AP-56)*

In a new file, `test/record/findings-for-later.test.ts`:

- recording one answers the finding with `forLater`, no `countsAgainst` and no
  `rejected`, and the work item's findings hold it;
- it adds the two events, in their order, by the same actor, and the note's text word
  for word, with the title of the finding's work item;
- each of the nine cases of the table of refusals, with its line, and after each the
  log has no new event;
- two of the cases at once, for each pair of steps the block's "So" names, and all three
  outcomes together: the first of the table is the one answered;
- `forLater` as the empty text, as `ap-2` and as `AP-2 `: refused;
- `forLater` beside `rejected: false` is recorded as for later;
- a done work item with a `forLater` that names no work item is refused as done, not at
  `forLater`;
- the note cannot be added (the test refuses events of the kind `note-added`): the call
  fails and the log has no `finding-recorded`;
- an open work item and a started one are taken as the work item it concerns;
- the id of another project's work item is refused, though this project has a work item
  of that number, and that other work item has no note;
- its "found by" side has its model on the work item's address, and it has no key of a
  "counts against" side;
- rejected later: the finding has `rejected: true` and no `forLater`, and the note is
  still there; rejected twice is refused as before;
- withdrawn: the findings leave it out, and the note is still there;
- `rework`: a finding for later recorded before a sub-agent's later requests starts no
  rework, and a fault at the same place does;
- `totals`: `faultsCaught`, `findingsRejected`, `faultsBy` and each week's
  `faultsCaught` do not count it; the finder's row has `findingsForLater` of 1; a finder
  with nothing else has a row; a row with none has `findingsForLater` of 0;
  `mixedFindings` counts it; with a period, one recorded before the period is in no
  row; and one rejected later counts in `findingsRejected` and no longer in
  `findingsForLater`;
- the feed: one entry for the finding, with `forLater` and no `countsAgainst`, and one
  for the note; rejected later, one more entry, and the first keeps its `forLater`; a
  finding recorded as rejected is still one entry, `finding-rejected`.

For the address, in `test/api/`: `forLater` as a number is refused with 400 before the
sign of life; a refusal of the record comes after the sign of life; the answer has
`finding` with `forLater`, and `item` with the finding; and the work item it concerns
then has the note on its own address. For the tool, in `test/mcp/`: the tool's fields
and its line, `look_up`'s line of such a finding, and a session that holds nothing is
refused as before. For the pages, in `test/pages/`: the cell and the tally of the Item
page, with rejected and for later together and for later alone; the figure "faults
found" without it; the History's line "recorded a finding", and its two lines when the
finding is rejected later; the feed's line with "for AP-33" as text; and the Quality
page's column "For later" and the share rejected with it.

Older tests that break: in `test/record/finding-totals.test.ts` and
`test/pages/quality-tables.test.ts`, each test that compares a whole row of `finders`
gains `findingsForLater`; in `test/api/totals.test.ts`, the rows of
`FIGURES_OF_FAULT_AND_REJECTED_FINDING` gain it; and the tests of the Quality page that
read the columns of Finders gain the column.

**Faults by work item (AP-55)**

Added on 2026-12-06, with AP-55. The human chose, on that day: the faults caught are
shown for each work item on the Quality page, in a section "Faults by work item" after
"Finders", for the page's period; its columns are the faults against the main agent, one
for each other name with a fault in the period, and the findings rejected; and a work
item that is not done stands at the end, marked with its status. `GET .../totals` takes
what it took and refuses what it refused, and still answers 200.

*The key*

- **`totals` gains `faultsByItem`,** a list, in every answer, empty when it has no row.
  It comes after `finders` and before `weeks`, which stays the last key.
- **The log is still read once for an answer,** as for the other figures of findings.

*Which work items have a row*

- **A work item of the project has a row when at least one finding recorded in the
  period, on it, is a fault or is rejected,** as the log tells each finding at the time
  of the answer. Its status plays no part: open, started, done or archived.
- **A finding falls in the period by the time it was recorded,** `from` included, as in
  "The figures on `totals`, exactly (AP-44)". A fault recorded in the period and
  rejected later is a rejected finding of the period.
- **A withdrawn finding and a finding for later are counted nowhere here.** A work item
  whose findings in the period are all withdrawn or for later has no row.
- **Another project's work items** have no row.

*A row*

- **`id` and `title`,** the title the work item has at the time of the answer.
- **`status`:** `open`, `started`, `done` or `archived`, as it is at the time of the
  answer.
- **`doneAt`,** when the work item was marked done: the moment as text, as `foundAt` of
  a row of `defects` is. A work item that was not marked done has no `doneAt`. An
  archived work item has none: done work is not archived. So a row has `doneAt` when
  its `status` is `done`, and only then.
- **`faults`,** a list with one entry for each name that a fault of the row counts
  against: `name` and `count`, how many of the row's faults in the period count against
  that name. The names are compared exactly. The entries are ordered by name, as
  `foundBy` of a row of `faultsBy` is: `Reviewer` before `developer`. A name's model
  does not split an entry. A row with no fault has an empty list.
- **`findingsRejected`,** how many of the row's findings in the period are rejected, 0
  for none.
- **`findingsBefore`,** in every row: how many findings of the work item that are
  faults or rejected were recorded before `from`, as the log tells each at the time of
  the answer, and 0 with no period. A withdrawn one and one for later are not counted.
  It tells a row that the period cuts from a whole one: its counts hold only what was
  recorded in the period.
- **The order of the keys inside a row is not part of the rule,** as for the other
  rows.

*The order of the rows*

- **First the rows with `doneAt`,** the one marked done first at the top. Two marked
  done at the same moment stand as the log has their two events, the one recorded first
  at the top, as the Project page's "Recently done" takes such a tie.
- **Then the rows without `doneAt`,** by the number of their ids, the smaller first:
  AP-9 before AP-10.
- **A period does not change the order:** it only leaves rows out.

*What adds up*

- **The `count` of every entry of every row adds up to the headline `faultsCaught`,**
  and the rows' `findingsRejected` to the headline `findingsRejected`.

*Every figure and place that reads findings*

No older figure changes. The Quality page shows the rows: [the pages](pages.md), "The
Quality page, exactly", "Faults by work item". No tool, and no other page, shows them.
The "faults caught, and rework, at least" of the Slice and Epic pages, which are not
built yet, are sums over a slice's or an epic's work items and no part of this list.

*What the human chose, and what this adds*

- **`human` has an entry and a column as any name,** though the human chose columns for
  the main agent and the sub-agents: a fault can count against `human`, and without it
  the rows would not add up to the faults caught.
- **`findingsBefore` and its line on the page** were added after the check of these
  rules: with a period, a row would else look better than the work item was.

*Tests of the record (AP-55)*

In a new file, `test/record/faults-by-item.test.ts`, with a whole record as
`test/record/finding-totals.test.ts` assembles one:

- no finding: the list is empty;
- a fault on a work item that is then marked done: one row, with each key and its
  value, `doneAt` the moment it was marked done;
- a fault on a started work item: its row has `status` of `started` and no `doneAt`;
  and on an open one: `open`;
- two faults against one name: one entry with a `count` of 2; faults against `main`,
  `developer` and `Reviewer`: three entries, `Reviewer` first and `main` last; and two
  names that differ by a capital letter: two entries;
- a finding recorded as rejected, alone on a work item: a row with an empty `faults`
  and `findingsRejected` of 1; and a fault rejected later: the same;
- a withdrawn fault alone, and a finding for later alone: no row; and each beside a
  fault: the row counts the fault only;
- the order: two work items marked done in the other order than they were created
  stand in the order they were marked done; two marked done at the same moment, the one
  with the larger number first, stand in that order, as the log has them; a started
  work item created first stands after both; and of AP-9 and AP-10, both started, AP-9
  is first;
- an archived work item has `status` of `archived` and no `doneAt`, and stands after
  the done; and one archived and brought back has the status it had;
- the title is the one the work item has now, after an edit;
- the period: a work item whose findings were all recorded before it has no row; one
  with a fault before it and a fault in it has a `count` of 1; a fault recorded at the
  very time of `from` is counted; and the order is that of the rows with no period;
- `findingsBefore`: 0 in each row with no period; with a period, a fault and a rejected
  finding recorded before it count, a fault recorded before it and rejected in it
  counts once, and a withdrawn finding and one for later from before it do not;
- another project's work item with a fault has no row;
- the counts add up to the headline's `faultsCaught` and `findingsRejected`, in a
  record with faults, rejected findings, a withdrawn one and one for later.

For the address, in `test/api/totals.test.ts`: `faultsByItem` is in the answer of a
project with no work, as an empty list; a row has each key with its value, `doneAt` as
the text of the moment; and the test of the order of the keys has `faultsByItem`
between `finders` and `weeks`.

Older tests that break: in `test/api/totals.test.ts`, the list `KEYS_AFTER_THE_PERIOD`
gains the key, and the test "the totals answer with a row for the main agent and a row
for the defect, after the rows" reads `rows`, `agents` and `defects` by their place
from the end, which moves by one; in `test/record/totals.test.ts`, the test that
compares the whole answer of a project with no work gains the key;
`emptyAnswer` of `test/pages/quality-portals.ts` gains it; and in
`test/pages/quality-lines.test.ts`, the test "a project with nothing has its seven
figures, the five lines for nothing, five empty tables, three empty charts and one
week" has six empty tables, with the new line after that of Finders, and its name
says six.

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
