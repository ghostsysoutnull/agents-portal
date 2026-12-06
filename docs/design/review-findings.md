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
| Quality page, headline numbers | Faults caught. The share caught: faults caught, over faults caught plus defects found. Rework, at least. Since AP-20, faults caught is one of the page's figures, and the share caught and the rework are two of the lines under them. |
| Quality page, a new section "Faults caught" | One row for each "counts against", with its model and effort: faults caught, and how many each finder found. |
| Quality page, a new section "Finders" | One row for each "found by", with its model and effort: faults found, findings rejected, and the share rejected. Since AP-20, the page's column for the faults found is headed "Faults caught". |
| Quality page, trends | The chart of defects found shows the faults caught beside them. Since AP-38, each week of `totals` has `faultsCaught` beside `defectsFound`. |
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
- **`look_up`** lists the findings after the notes, one line each.

**The figures on `totals`, exactly (AP-44)**

Added on 2026-12-06, with AP-44. "In answers" above says what `totals` gains:
`faultsCaught`, `findingsRejected`, `rework`, `faultsBy` and `finders`. This block
settles what that leaves open. `GET .../totals` takes what it took and refuses what it
refused, and still answers 200. All five keys are in every answer. No page showed them
until the Quality page, AP-20, which shows them since 2026-12-06, but for
`findingsRejected` of the whole period: [the pages](pages.md), "The Quality page,
exactly".

*Where the keys are*

- **`faultsCaught`, `findingsRejected` and `rework`** come after `overhead` and before
  `rows`, in that order. **`faultsBy` and `finders`** come after `defects`, in that
  order. They were the last two keys until AP-38, which puts `weeks` after them.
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
  in one of the two.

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

- **The rows hold every finding in the period,** faults and rejected findings. Each is
  in one row. A row holds the findings found by one name, compared exactly, on one model
  and one effort: those of the "found by" side, `foundByModel` and `foundByEffort` on a
  work item's own address.
- **A row** is `foundBy`; `model` and `effort` when it has them; `faultsFound`, how many
  of its findings are faults; `findingsRejected`, how many are rejected; and
  `mixedFindings`, how many of all its findings have a mixed "found by" side. Each count
  is 0 when it counts nothing.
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
