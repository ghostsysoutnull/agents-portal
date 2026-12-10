# Design: the retrospective

Status: agreed on 2026-12-06. The questions the human answered are at the end. Built:
its start, takeover and reading with AP-123, when one is due with AP-124, its kinds of
fault and sorting with AP-125, its suggestions with AP-126, its skill `/retrospective`
with AP-127, the work since the last one with AP-144, its section of the Quality page
and lines of the feed with AP-128 and AP-142, and the Retrospective page with AP-154.
The first retrospective ran as AP-145 on 2026-12-06, and AP-129 then turned on the
lines that say one is due.
"How a human judges the retrospectives" was designed with AP-239 and agreed on
2026-12-09, on two samples, and built the same day with AP-248, AP-250 and AP-251.

Part 12 of the design. It says how an agent looks back on what the portal recorded and
changes how the agents work, for "Retrospective" in the [scope](../scope/scope.md) and
principle 12 of the [vision](../vision/vision.md). It builds on [the records](records.md),
[the session exchange](session-exchange.md), [review findings](review-findings.md),
[the API and MCP surface](api-and-mcp.md) and [the pages](pages.md), and adds to each of
them.

## Why

Until now an agent read from the portal where the work stands, and nothing about how it
went. On 2026-12-06 this build's record had 730 faults caught, 42 reports found not
real and 22 defects. They were shown to the human on the Quality page, and no tool
handed them to an agent.

This build did the step by hand: at the end of a session the lead counted its faults and
added a rule to "The lead's own check" in the [build guidelines](../build/guidelines.md).
The counts did not fall: 10, 9, 8, 15, 12 and 15 on six work items. Three things were
missing, and this design adds them:

- **A step of its own,** not the last minutes of a long session.
- **The findings themselves are read,** not only their count.
- **Each change is checked afterwards,** and taken out when it did not help.

## How one runs

1. **The portal says that a retrospective is due.** "When one is due" below has the
   signs.
2. **A session starts it** with the skill `/retrospective`, between two work items. No
   word of the human is needed. The human can say "not now", and it then stays due.
3. **The start is recorded.** The retrospective gets a number and a work item of its
   own, which the session holds. The portal starts nothing by itself: no agent, no
   window and no program.
4. **The agent reads one answer:** the findings under no kind yet, the kinds of fault
   with their counts, the suggestions with their figures, the defects that got a cause,
   and the work items finished, with their cost and time.
5. **It sorts each new finding into a kind of fault.**
6. **It judges each suggestion in effect:** helped, withdrawn, or still watched.
7. **It makes at most three new suggestions,** so that the rules do not pile up, and
   puts them into effect: it changes the agents' own rules and instructions, and
   commits.
8. **It closes the retrospective** by finishing its work item. The closing note is the
   retrospective's summary. It tells the human in a few lines what was suggested and
   changed.

## What is kept

| Thing | What it is | What is kept about it |
| --- | --- | --- |
| Retrospective | One look back on a project's record. | Its number within the project, its work item, the session that started it and when. Its summary is the closing note of its work item. |
| Kind of fault | A name for faults that are alike. | Its number within the project, its name, and one line that says what belongs under it. |
| Suggestion | One change to how the agents work. | Its number within the project, the retrospective that made it, one line that says what to change, the kind of fault it is about, its state, and the commit that put it into effect. |

- **A finding is under one kind, or under none yet.** Faults and rejected findings are
  sorted. A finding for later and a withdrawn one are not.
- **A suggestion's state** is one of: made, in effect, helped, withdrawn. "Still
  watched" means in effect and not judged yet.

## A retrospective is a work item

- **Starting one creates a work item of kind task** and claims it for the session. Its
  title is "Retrospective 3". Its description is written by the portal, in the shape of
  [the texts](texts.md).
- **So cost, time and commits reach it** as for any work, with nothing new built for
  them. A commit that changes the instructions names its id.
- **It is under way while its work item is started,** and closed when that work item is
  done. `finish` closes it, with the summary as its closing note.
- **Only one is under way in a project.** A start while another live session holds it is
  refused, and the answer names that session, as a refused claim does.
- **It can be taken over.** When the session that held it died, handed off or claimed
  other work, the next session that starts a retrospective gets the same one, with the
  same number, and goes on.
- **A start is not refused when none is due.** A human can ask for one at any time.
- **A retrospective's own work item is not counted** among the finished work items that
  make the next one due, and not in a suggestion's figure.

## When one is due

The portal checks two signs. Both are counted from the start of the last retrospective,
or from the project's start when there was none.

| Sign | Due when |
| --- | --- |
| Work items finished | 10 or more |
| Defects that got a cause | 1 or more: a cause that names a work item, not "unknown" |

- **Never due while one is under way.**
- **The list is fixed.** Choosing or tuning it is in the scope's "Later".
- **It is worked out from the record** each time it is asked for. Nothing runs on a
  timer for it.

## How an agent learns of it

**The answer of `finish`** gains one line when a retrospective is due, so that the
session that crosses the mark is told between two work items:

```
AP-96 is done.
A retrospective is due: 10 work items were finished since retrospective 3. Run /retrospective before your next work item.
```

The line names the signs that hold: "10 work items were finished", "1 defect got its
cause", or both joined with "and". With no retrospective before, it reads "since the
project began".

**The briefing** gains a section "Retrospective", after the last handoff. It is there
only when it has something to say. Since AP-124 and AP-126 its lines word for word are
in their blocks below; this is how it was first sketched:

```
Retrospective: due. 12 work items were finished and 1 defect got its cause since retrospective 3.
Suggestions still watched:
- 7: The brief says what a missing field gets. Kind: a rule with a gap. 2.1 for each work item before, 0.8 after, on 5 work items.
```

- **Its first line** is there when one is due, or when one is under way: "Retrospective:
  retrospective 4 is under way, held by session 30." or "Retrospective: retrospective 4
  is under way and not held. Run /retrospective to go on with it." Since AP-124: "Due,
  and how an agent is told (AP-124)" below has every line word for word.
- **Its list** has the suggestions in effect that are not judged yet. A suggestion that
  helped stays in the instructions and leaves the briefing.
- **The `/lead` skill gains two lines:** when `finish` or the briefing says one is due,
  run `/retrospective` before the next claim, unless the human said not now.

## Kinds of fault

- **The retrospective makes the kinds.** A kind has a name of one line, such as "a rule
  with a gap", and one line that says what belongs under it. Two kinds of a project do
  not have the same name.
- **A kind names what went wrong, not where.** "A refusal whose status is not named",
  not "the tests of AP-40".
- **An existing kind is used before a new one is made.** The skill says so.
- **Sorting is one call for many findings:** up to 200, each with its work item, its
  number and its kind. All of them are recorded, or none.
- **A finding can be sorted again.** The later sorting holds.
- **An ordinary session records nothing more.** The lead records a finding as it does
  today, with no kind.
- **A new finding has no kind until the next retrospective.** So a figure that counts a
  kind says how many findings of its work items are still under none.

## Suggestions and their figure

- **A suggestion is one line** that says what to change in how the agents work, and it
  names one kind of fault.
- **At most three are made in one retrospective.** A fourth is refused.
- **In effect:** the agent changed the instructions and committed. The call that says so
  carries the commit's id.
- **Helped or withdrawn:** a later retrospective judges it, with one line that says
  why. The portal shows the figure and judges nothing itself, as the vision's principle
  7 asks: it is evidence to read.
- **A withdrawn suggestion is undone:** the retrospective that withdraws it takes its
  change out of the instructions.
- **The moves:** made to in effect or to withdrawn; in effect to helped or to
  withdrawn; helped to withdrawn, when the kind came back after all. Withdrawn is the
  end. Any other move is refused.

**The figure** of a suggestion in effect, about a kind:

| Part | What it counts |
| --- | --- |
| Before | The findings under its kind on the last 10 work items finished before it took effect, for each work item. |
| After | The findings under its kind on the work items first claimed after it took effect and finished since, for each work item. |
| Not sorted yet | How many findings of the "after" work items are under no kind. |

A work item claimed before the suggestion took effect and finished after it is in
neither part: both ways of working had a hand in it. The figure reads "2.1 for each work
item before, 0.8 after, on 5 work items". The skill judges a suggestion only when at
least 5 work items stand in "after".

**The choice of model and effort stays with the human.** A retrospective makes no
suggestion about it. What it reads about cost and time goes into its summary, for the
human.

## The tool and the addresses

**A new MCP tool, `retrospective`.** It takes `session`, the name of an `action`, and
the action's fields. An action that is not known is answered with the list of actions.
An ordinary session never calls it.

| Action | What it does | REST address |
| --- | --- | --- |
| `start` | Starts a retrospective or takes one over, and answers the reading. | `POST /projects/{project}/retrospectives` |
| `read` | Answers the reading again. | `GET /projects/{project}/retrospectives` |
| `kind` | Makes a kind of fault, from `name` and `belongs`. | `POST /projects/{project}/retrospectives/kinds` |
| `sort` | Sorts `findings` into kinds. | `POST /projects/{project}/retrospectives/sort` |
| `suggest` | Makes a suggestion, from `text` and `kind`. | `POST /projects/{project}/retrospectives/suggestions` |
| `state` | Sets a suggestion's state, with `commit` or `why`. | `POST /projects/{project}/retrospectives/suggestions/{suggestion}/state` |

- **The four that write** need a retrospective under way, held by the session that
  calls.
- **Closing has no action.** `finish` closes the retrospective's work item.
- **The reading** holds: whether one is due and why; the retrospectives; the kinds with
  their counts; the suggestions with their states and figures; the findings under no
  kind, oldest first and at most 200 at a time, with the count of the rest; the defects
  that got a cause since the last retrospective; and the work items finished since it,
  each with its cost, its working time and its count of findings. Since AP-124 the
  address's answer holds whether one is due and why; the tool's text does not, and the
  skill reads the due from the briefing and from `finish`. Since AP-144 the defects and
  the work items come from an address of their own,
  `GET /projects/{project}/retrospectives/since-last`, which the tool reads for `start`
  and `read`.
- **The Quality page reads the same address,** and since AP-144 not the defects and the
  work items.

**Five kinds of event:**

| Kind | Added when | Details |
| --- | --- | --- |
| `retrospective-started` | a retrospective is started | retrospective, item |
| `kind-created` | a kind of fault is made | kind, name, belongs |
| `findings-sorted` | findings are sorted into kinds; since AP-125, only when a finding changes kind | the findings: for each its work item, its number and its kind |
| `suggestion-made` | a suggestion is made | suggestion, retrospective, kind, text |
| `suggestion-state-set` | a suggestion's state changes | suggestion, state, and the commit or the line that says why |

A start adds `item-created`, `item-claimed` and `retrospective-started` together. A
takeover adds `item-claimed` alone. `findings-sorted` names work items and is in no work
item's history, as `order-set` is not.

The exact fields, refusals and statuses of each address are written here with the work
item that builds it, as the other parts of the design do.

## The skill

`/retrospective` is a third skill beside `/lead` and `/handoff`, in the repository and
among the templates. It tells the agent to:

1. **Start,** after taking the lead when the session has not.
2. **Sort** the findings under no kind, 200 at a time, until none is left. The sorting
   can be handed to a sub-agent, since it is the long part.
3. **Read again and judge** each suggestion still watched that has 5 work items after
   it.
4. **Suggest,** at most three times: each suggestion about one kind, each a change to a
   file that an agent reads when it starts its work. Changing or removing a rule comes
   before adding one.
5. **Put into effect:** change the file, commit with the retrospective's work item id,
   and set the state with the commit.
6. **Close** with `finish` and a closing note in the usual shape, and tell the human in
   a few lines.

## Where it is shown

| Place | What it shows |
| --- | --- |
| Quality page, a new section "Retrospectives", after "Faults by work item"; built with AP-128 and AP-142 | A line when one is due, and why. Each retrospective: its number, its session, when, and the excerpt of its summary, with a link to its work item. A table of suggestions, by number: what to change, its kind, its state, the commit, and its figure, since AP-250 the figure as judged of a judged one. A table of kinds of fault, by name: what belongs under it, the faults caught and the findings rejected. One line with how many findings are under no kind. |
| Quality page, the same section, a table "Work after each retrospective"; built with AP-251 | One row for the work finished before the first retrospective and one for the work after each: how many work items, their money, working time, faults caught and faults the human found for each work item, the defects they caused, and the retrospective's own cost and how its suggestions stand. "The work after each retrospective: the address and the table (AP-251)" below. |
| Retrospective page, built with AP-154 | Everything about one retrospective: what it read, the findings it sorted under each kind, its suggestions, the older suggestions it judged, its closing note and its history. "The Retrospective page (AP-154)" below. |
| Activity page | The feed has a line when findings are sorted, and when a suggestion is made, put into effect, judged as helped or withdrawn. The start and the close are the claim and the finish of the work item, which the feed has already. |
| Telegram | Nothing new. The claim and the finish already reach the chat. |
| Briefing and `finish` | As "How an agent learns of it" above. |

The tables are ordered by number and by name, never by a figure: the page ranks nothing.

## What it costs

- **An ordinary session:** no call more. `finish` answers one line more when one is
  due, and the briefing a few lines when there is something to say.
- **A retrospective:** one work item. Its cost and time are on its own page, so the
  human can set them against what it changed.
- **The first one on this build** reads 730 faults and 42 rejected findings, 200 at a
  time. The ones after it read what 10 work items brought.

## What changes in the other docs when it is built

- [The records](records.md): the five kinds of event and the three things.
- [The session exchange](session-exchange.md): the briefing's new section.
- [The API](api-and-mcp.md): the tool `retrospective`, the addresses, the line of `finish`, and
  the third skill.
- [Review findings](review-findings.md): a finding's kind.
- [The pages](pages.md): the section of the Quality page and the feed's lines.
- [The texts](texts.md): the shape of a kind's two lines and of a suggestion's line.
- [Build guidelines](../build/guidelines.md): the lead no longer counts its faults by
  hand at the end of a session. The two lists of "The lead's own check" stay, and become
  what a retrospective changes.

## The work items

Seven, each of 15 to 25 minutes, in this order. They were made on the portal on
2026-12-06, when this design was agreed, as AP-123 to AP-129: in slice 17, "You see an
agent look back on the work and change how it works", and in epic 3, Quality.

1. **A retrospective can be started, taken over and closed,** as a work item of its own.
2. **The portal says when one is due,** in the answer of `finish` and in the briefing.
3. **Findings are sorted into kinds of fault,** and the kinds are counted.
4. **Suggestions are made and judged,** with their figure, and the briefing lists the
   ones still watched.
5. **The skill `/retrospective`,** and the lines in `/lead` that send an agent to it.
6. **The section "Retrospectives" of the Quality page,** and the feed's lines.
7. **A check:** the first retrospective is run on this build's own record. It ran as
   retrospective 1, AP-145, on 2026-12-06; AP-129 turned the lines on after it.

## The rules in full

### Started, taken over and closed (AP-123)

Settled on 2026-12-06. AP-123 gives a retrospective its number, its work item and the
session that holds it, and the tool's two actions `start` and `read`. Whether one is
due, the kinds of fault, the suggestions and their figures come with the work items
after it, and add to the reading.

**A retrospective**

- **Its number** is counted within its project, from 1, in the order they were started.
  It never changes, and no number is used twice. Each project counts its own: AP and XY
  can each have a retrospective 1.
- **Its work item** is a task, created by its start. Its title is "Retrospective 3", with
  the number. It is in no slice and no epic. Its description is this text, word for
  word, the same for each:

  ```
  An agent reads the project's record and changes how the agents work.

  You get: the faults caught sorted into kinds, the changes made before judged, and at most three new changes to the agents' rules, each in a commit you can read and undo. Without it, the same kinds of fault come back from one work item to the next.
  ```

- **Under way** means: the newest retrospective of the project, whose work item is
  started. Only the newest can be. One whose work item is done is closed, and one whose
  work item is archived is not under way. A work item that is created and claimed at
  once is started, so a retrospective's work item is never open.
- **Brought back:** when the newest one's work item is archived and then brought back
  before any new start, it is started again, so it is under way again, and the next
  start takes it over. An older one brought back after a newer one was started stays an
  ordinary started work item, never under way again.
- **Everything else is the work item's own,** as for any work item, and the portal
  refuses none of it:
  - Its claims, notes, findings, cost, time and commits.
  - `finish` closes the retrospective, and its closing note is the summary.
  - A handoff that names it among the work items done closes it too, with no closing
    note, so with no summary. AP-127, the skill, tells the agent to close with `finish`.
  - A `claim` of its work item takes it over, as a start would, and answers as a claim.
  - Its title, description and kind can be edited, and it can be placed in a slice or an
    epic. It stays the same retrospective with the same number: what makes a work item
    a retrospective is its `retrospective-started`, never its title or its kind. Edited
    to a defect, its `finish` needs a cause, as any defect's does.
- **It is listed and counted as any work item of its kind is:** on the Project page, in
  the briefing's claims and started work items, on the Activity page and on the Quality
  page. Leaving it out of the work items that make the next one due is AP-124's.

**Starting: `start`, and `POST /projects/{project}/retrospectives`**

- **It takes** `session`, needed, a whole number from 1. Nothing else is read: a field
  beside it is not refused, as at the other addresses.
- **When the newest retrospective is under way and held by the session that calls,** it
  adds no `item-created`, no `item-claimed` and no `retrospective-started`. At the
  address the call is still that session's sign of life, a `session-seen`, as for any
  call that names a session. It is answered with `begun` set to `already-held`.
- **When it is under way and held by no session,** it is taken over: one `item-claimed`
  of its work item, by the session that calls. The session that held it before died,
  handed off or claimed other work: any of the three. `begun` is `taken-over`.
- **When it is under way and held by another session,** the start is refused with 409,
  after the sign of life, with the line of a refused claim, word for word: "Work item
  AP-130 is held by session 29: claim another work item, or ask that session to finish
  or hand off." Nothing else is added.
- **When none is under way,** for no retrospective yet, or the newest closed or
  archived, a new one is started: `item-created` of the task, `item-claimed` of it and
  `retrospective-started`, added together and in this order, all three by the session.
  `begun` is `new`.
- **A claim ends the session's claim before,** as any claim does: a session that holds
  AP-118 and starts a retrospective holds only the retrospective's work item after it.
- **A start is never refused for not being due.** A human can call the address with
  any session that has not ended, a dead one included: it comes back with the call.
- **It is answered** with 200 and three keys, five since AP-125 with `kinds` and `unsorted`, six since AP-126 with `suggestions`: `retrospective`, the one the session holds
  now; `begun`; and `retrospectives`, as the reading below.

**Reading: `read`, and `GET /projects/{project}/retrospectives`**

- **It takes** `?session=`, optional, as every read of a project does: named, the read is
  that session's sign of life.
- **It is answered** with 200 and `retrospectives`: every retrospective of the project,
  in the order of their numbers, an empty list when there is none.
- **A retrospective in an answer** has: `number`; `item`, its work item's id; `session`,
  the session that started it; `startedAt`, the time of its `retrospective-started`;
  `status`, its work item's status now, `started`, `done` or `archived`; and `heldBy`,
  the session that holds its work item now, absent when none does. A session that took
  it over is in `heldBy`, never in `session`. Since AP-142 also `summary`, the closing
  note of a done one: "The Quality page and the feed, second part (AP-142)".
- **AP-124 to AP-126 add keys beside `retrospectives`.** A test that compares a whole
  answer of this address will change with them.

**What is refused, and when,** at both addresses as at the others:

- **A body or a query that does not fit** is refused with 400, before the sign of life:
  a start without `session`, or with one that is not a whole number from 1.
- **A project that does not exist** is refused with 404.
- **A session the project does not have** is refused with 404, and one that has ended
  with 409. At the address the sign of life is what refuses them, so nothing is added.
  In the record, `start` checks the project, then the session, and only then reads the
  retrospectives.
- **A session that was taken for dead comes back with the call,** as with any call: it
  gets its work item back first when it may, and the answer tells it. A dead session that
  held the retrospective and calls `start` gets it back, and is answered `already-held`.
  When another session has taken it over since, it is refused as above, and the answer
  has `cameBack` with `regained` false.
- **In the record alone,** with no sign of life before it, the same dead session's
  `start` finds the claim lapsed and takes the retrospective over: one `item-claimed`,
  and `taken-over`. The record's tests pin that; the address's tests pin
  `already-held`.
- **A refusal adds no event** but those of the sign of life that came before it.

**The event `retrospective-started`**

- **Its details** are `retrospective`, the number, and `item`, the work item's id. Its
  actor is the session.
- **It is in no work item's history,** though its details name one as `item`. A work
  item's history takes every event whose `item` or `cause` is the work item, in
  `namesWorkItem` of `src/record/work-items.ts`; that function leaves this kind out by
  its kind. The work item's history already has its creation and its claim, and the Item
  page shows nothing new.
- **Other readers of an event's `item`:** the findings of a work item read each event
  that names it and pass over every kind but their own, so this one changes nothing
  there.
- **It is no entry of the Activity feed,** and sends nothing on Telegram. The
  `item-created` and the `item-claimed` before it are entries of the feed. Of the two,
  only the claim reaches Telegram: a task's creation is never sent.
- **Search, the briefing, totals and every figure** read it nowhere. No test can show
  that something does not read it; the reviewer of the code checks it, by searching
  `src/` for the kind. AP-124 is the first to read it, for when one is due: since
  AP-124 the briefing's two addresses, the answer of `finish` and the reading do, and since
  AP-126 the figure of a suggestion, which leaves the retrospectives' work items out.

**The tool `retrospective`**

- **It takes** `session`, needed, and `action`, text, needed. Fields of later actions are
  added with them.
- **`start` calls the start's address, and `read` the reading's,** with the session.
- **An action that is not known** is answered by the tool itself, before any call of the
  API, so it adds no sign of life. As for every call of a tool, its sizes are still
  measured: one `tool-call-measured` is added, and nothing else. Its line, for the action
  `stop`, is: `No action "stop": the actions are start and read.` Since AP-125 the list
  is "start, read, kind and sort", and since AP-126 "start, read, kind, sort, suggest and
  state", in those blocks below. A missing `action`, or
  one that is not text, is refused by the tool's input schema, as for every tool.
- **What `start` answers** is one line, then on the next line, with no blank line
  between, the reading's text. The first line is one of:
  - new: `Retrospective 2 started, as work item AP-131.`
  - taken over: `Retrospective 2 taken over, as work item AP-131.`
  - already held: `This session holds retrospective 2 already, as work item AP-131.`
- **The reading's text,** for `read` and after the start's line, is a section with a line
  for each retrospective. Since AP-125 two sections follow it, the kinds and the findings
  under no kind, so the answer below is whole only with those two sections after it. A
  whole answer of `start`, word for word, before AP-125:

  ```
  Retrospective 2 taken over, as work item AP-131.
  Retrospectives:
  - Retrospective 1, AP-130, by session 24: done.
  - Retrospective 2, AP-131, by session 24: started, held by session 31.
  ```

  The session after "by" is the one that started it. The status part is the one of
  `look_up`: `started, held by session 31`, `started, not held`, `done` or `archived`.
  With none it is `Retrospectives: none`. A session that came back has its usual line
  before all of it, as for every tool.
- **The tool's description** is "Start, take over or read a retrospective.", and
  `action`'s is "start or read". Since AP-125 both name the actions `kind` and `sort`
  too, and since AP-126 `suggest` and `state`: their blocks below.
- **Its place among the tools** is last, after `handoff`.
- **The lead skill's list of tools stays as it is:** an ordinary session never calls the
  tool. AP-127, the skill `/retrospective`, names it.

**Tests to have**

- Record: the first start creates retrospective 1 and AP-n, with the three events in
  order, the title and the description word for word, and the session as actor.
- Record: a second start by the same session adds nothing, and is `already-held`.
- Record: a takeover after the holder claimed other work, after it handed off, and after
  it fell silent for 30 minutes: one `item-claimed` each, same number, same work item.
- Record: a start while another live session holds it is refused with the line above,
  and the events are as before.
- Record: after the work item is finished, the next start is retrospective 2 with a new
  work item; after it is archived instead, the same. The holder lets go of it by
  claiming other work first, since a held work item cannot be archived.
- Record: the newest archived and brought back before a new start is taken over; an
  older one brought back after a newer one was started gives a new start.
- Record: a dead session that held it and starts it, with no sign of life before, takes
  it over.
- Record: after its title is edited, it keeps its number.
- Record: a project's numbers are its own: XY's first start is retrospective 1 while AP
  has two.
- Record: an unknown project, an unknown session and an ended session are each refused,
  and add nothing. The order is tested where two apply at once: an ended session while
  another session holds the retrospective is refused as ended.
- Record: the start ends the session's claim on another work item.
- Record: the reading in order of number, with `status` and `heldBy` for a held one, a
  not held one, a done one and an archived one, and `heldBy` absent when none holds it.
- Record: `retrospective-started` is not in the work item's history, and no feed entry.
- API: both addresses, each status above, a refusal before the sign of life (400) and
  one after it (409). A dead session that held it and comes back with `start`: 200,
  `already-held`, and `cameBack` with `regained` true. One that another session took it
  over from since: 409, with `cameBack` and `regained` false.
- MCP: `start` new, taken over and already held, a whole answer word for word, `read`
  with none and with two, a dead session's line before `This session holds
  retrospective 2 already…`, an unknown action that adds one `tool-call-measured` and
  no sign of life, and the list of tools in `test/mcp/endpoint.test.ts` with
  `retrospective` last, its title saying the tools it lists.

### Due, and how an agent is told (AP-124)

Settled on 2026-12-06. AP-124 works out whether a retrospective is due, and says so in
the answer of `finish`, in the briefing and in the reading. The briefing's list of
suggestions still watched comes with AP-126, and the lines of `/lead` with AP-127.

**The mark**

- **The mark is the newest retrospective's `retrospective-started`,** whatever the
  status of its work item now: under way, done or archived. With no retrospective, the
  mark is the project's start, and every event of the project counts.
- **"Since the mark" goes by the log's order,** not by time: an event counts when it
  comes after the mark in the project's log. Events added together with the mark are
  before it or are it, so none of them counts.

**The two signs**

- **Work items finished:** the work items with an `item-finished` after the mark, of any
  kind, whether `finish` or a handoff finished them. A work item is finished once, so
  each counts once.
- **Defects that got a cause:** the work items with a `cause-recorded` after the mark. A
  finish with the cause `unknown` records no `cause-recorded`, so it does not count. A
  cause is recorded only when a defect is marked done, by `finish` or by a handoff, so
  each counts once. Since AP-25 a cause is also recorded or corrected after the finish,
  by the `cause` address: the count is of work items, so a defect still counts once,
  and a correction after the mark is a sign.
- **The work item of any retrospective** of the project, the newest or an older one, is
  counted in neither sign, whatever its kind now.
- **Due** means: no retrospective is under way, and 10 or more work items were finished,
  or 1 or more defects got a cause, or both. 10 and 1 are named constants of the record.
- **A sign holds** when it alone would make one due. Only the signs that hold are named:
  with 12 finished and no cause, the count of causes is not given; with 3 finished and
  1 cause, the count of finished work items is not given.

**In the record**

- **`findDue(project)`** of the retrospectives answers the due, or nothing when none is
  due: `finished`, present only when that sign holds; `causes`, present only when that
  sign holds; and `since`, the number of the newest retrospective, absent when there is
  none. A project that does not exist is refused, as for `getAll`.
- **`findForBriefing(project)`** answers `{ due }` when one is due, `{ underWay }` when
  one is under way, with `number` and `heldBy`, absent when no session holds its work
  item, or nothing when neither. Never both: one under way is never due.
- **What it may cost:** each of the two reads the project's events once, with the
  retrospectives, the claims and the work items they need. They are read only by the
  three answers below, each once for an answer: never by the Activity page or the
  Project page. The Quality page will pay for it when AP-128 has it read the reading.
  Since AP-128 it does.
  The tests that count the reads of the Activity and Project answers,
  `test/api/activity-work-reads.test.ts` and `test/api/standings-reads.test.ts`, guard
  it; the reviewer of the code checks that nothing else calls the two.
- **Measured on 2026-12-06,** on a copy of this build's record, 23,665 events of AP:
  `findDue` and `findForBriefing` took about 3 ms each, after a first call of 22 ms.
  They found 96 work items finished and 10 defects with a cause, since the project
  began.

**In the answers**

- **`POST .../items/{item}/finish`** gains `retrospectiveDue`, the due as above, read
  after the finish is recorded, and absent when none is due. The answer of a finish that
  is refused is as before.
- **`GET /projects/{project}/retrospectives`** gains `due`, beside `retrospectives`,
  absent when none is due. `POST`, the start, does not read the due and its answer has
  no `due`: one is under way after a start, so none could be due.
- **The briefing,** in the answer of `lead` and of `GET /projects/{project}/briefing`,
  gains `retrospective`: `{ "due": {...} }` or `{ "underWay": { "number": 4, "heldBy":
  30 } }`, absent when neither. The record's `Briefings` class stays as it is: the two
  addresses add it, so that the Activity page and the Project page, which read the
  briefing's parts, do not pay for it.
- **A handoff's answer** is as before: the session ends, and the next one reads it in
  its briefing.

**The signs in words,** the same in every place:

- Finished only: `12 work items were finished`.
- Causes only: `1 defect got its cause`, and for more `2 defects got their cause`.
- Both: `12 work items were finished and 1 defect got its cause`.
- Then ` since retrospective 3`, or ` since the project began` when there is none.

**The line of `finish`,** after its line as before, on the next line, when the answer
has `retrospectiveDue`:

```
AP-96 is done.
A retrospective is due: 10 work items were finished since retrospective 3. Run /retrospective before your next work item.
```

A defect's first line is its own, as before: `AP-97 is done; its cause is AP-80.`

**The briefing's section,** right after the last handoff, also when that reads "Last
handoff: none", and before the dead sessions, one line, and no line at all when the
briefing has no `retrospective`, not even "Retrospective: none". Since AP-126 the list of
suggestions still watched follows it, also when there is no such line: "Suggestions,
their states and their figure (AP-126)" below:

- Due: `Retrospective: due. 12 work items were finished and 1 defect got its cause since retrospective 3.`
- Under way and held: `Retrospective: retrospective 4 is under way, held by session 30.`
- Under way and not held: `Retrospective: retrospective 4 is under way and not held. Run /retrospective to go on with it.`

**Switched off until AP-127.** The human chose it on 2026-12-06: without the skill, the
two lines would tell every session to run `/retrospective`, which does not exist yet,
and on this build one is due at once. Since AP-127 the skill exists, and the human chose
on 2026-12-06 that the lines stay off until AP-129, the first retrospective of this
build, which turns them on as its first step, so that it runs when the human watches.

- **`AppAssembly` in `src/main.ts` gains `retrospectiveLines`,** optional, `true` or
  absent. The portal's own assembly in `main.ts` leaves it out until AP-129.
- **Absent, the text of `finish` and of the briefing have no retrospective line,** as
  before AP-124. Present, they have the lines above.
- **The REST answers are the same either way:** `retrospectiveDue`, the briefing's
  `retrospective` and the reading's `due` are always there when they apply.
- **The MCP tests of the lines pass it.** One test pins that with it absent neither line
  is written, for a finish and a briefing where one is due.
- **AP-129 removes the option,** and the lines are always written. It was AP-127 until
  the human's choice above.
- **Since AP-129, on 2026-12-06,** the option is gone and the lines are always written.
  The first retrospective did not run inside AP-129 as planned above: it ran first, as
  retrospective 1 with its own work item, AP-145, in session 34, and AP-129 then turned
  the lines on.

**The tool `retrospective`:** its reading's text gains no line for the due in AP-124.
AP-127, the skill, reads the due from the briefing and from `finish`.

**Tests to have**

- Record: no retrospective, 9 work items finished: not due; the 10th: due, `finished`
  10, no `causes`, no `since`.
- Record: one defect finished with a cause: due with `causes` 1 and no `finished`; with
  `unknown`: not due; two defects with causes: `causes` 2.
- Record: both signs: both counts.
- Record: work items finished before the newest retrospective's start do not count, and
  those finished while it was under way count once it is closed; `since` is its number.
- Record: never due while one is under way, with 10 finished during it.
- Record: the retrospective's own work item, finished, is not counted: 9 others and it
  are not due. An older retrospective's work item, finished after a newer start, is not
  counted either.
- Record: a newest retrospective archived is still the mark.
- Record: work items finished by a handoff count, and a defect marked done by a handoff
  with a cause counts in `causes`.
- Record: a retrospective's work item edited to a defect and finished with a cause is
  counted in neither sign.
- Record: every event of one moment, so that only the log's order can tell before the
  mark from after it.
- Record: each project counts its own.
- Record: `findForBriefing`: due; under way and held; under way and not held, after its
  holder claimed other work; nothing.
- Record: a project that does not exist is refused by both.
- API: `retrospectiveDue` present on the 10th finish and absent on the 9th; present on
  the finish that closes a retrospective while 10 others were finished during it; a
  refused finish has none and adds nothing; `due` in the reading, and none in the
  answer of a start; `retrospective` in the briefing of `lead` and of
  `GET .../briefing`, each of its three forms, and absent.
- MCP: the line of `finish`, word for word, with the signs in each wording, `1 defect
  got its cause` and `2 defects got their cause` both, and each of the two endings; a
  dead session's line before the two lines of `finish`; the briefing's line in each of
  its three forms, after "Last handoff: none" and after a handoff; no line when there is
  nothing.
- Older test that breaks: `test/mcp/finish.test.ts`, "finish of a defect with its cause
  names the cause", compares the whole text of a finish whose cause makes one due. Its
  portal leaves `retrospectiveLines` out, so it stays as it is until AP-129 removes the
  option; then it gains the second line.

### Kinds of fault, and findings sorted into them (AP-125)

Settled on 2026-12-06. AP-125 lets the session that holds the retrospective make kinds of
fault and sort findings into them, and adds the kinds and the findings under no kind to
the reading. Suggestions come with AP-126, and the Quality page's table of kinds with
AP-128.

**Words**

- **A finding to sort** is a fault or a rejected finding that is not withdrawn. A finding
  for later and a withdrawn one are never sorted. "A fault" is as in
  [review findings](review-findings.md): neither rejected, nor withdrawn, nor for later.
- **A finding for later that was rejected afterwards** is rejected now, with no
  `forLater`, as [review findings](review-findings.md) says, so it is sorted as any
  rejected finding is. What decides is the finding's outcome now, never the details of
  its `finding-recorded`.
- **A finding's kind** is the kind of the newest `findings-sorted` entry that names it,
  by the log's order. With no such entry it is under no kind.
- **Any work item of the project** is read, whatever its status: open, started, done or
  archived, and the retrospectives' own work items too. Archiving a work item does not
  undo a fault found in it.

**A kind of fault**

- **Its number** is counted within its project, from 1, in the order they were made. It
  never changes, and no number is used twice. AP and XY can each have a kind 1.
- **It belongs to the project,** not to the retrospective that made it: a later
  retrospective sorts into the kinds of an earlier one.
- **Its `name`:** text, not empty, at most 100 characters, with no line break and no space
  at either edge. The same rules as a finding's `foundBy`, judged in that order: empty,
  too long, a line break, a space at an edge. The first that applies is named.
- **Its `belongs`,** what belongs under it: text, not empty, at most 500 characters, with
  no line break. The same rules as a finding's `text`, in that order. It may start or end
  with a space.
- **Two kinds of a project do not have the same name.** The same means equal once both
  are put in lower case with `toLowerCase()`, and nothing else: "A rule with a gap" and
  "a rule with a gap" are the same, "a rule with a gap." is another.
- **Nothing about a kind changes once made:** changing and joining kinds are left out.

**Who may write**

- **`kind` and `sort` need a retrospective under way, held by the session that calls.**
  Under way is as AP-123 says: the newest, while its work item is started.
- **No retrospective under way,** none yet or the newest closed or archived: refused with
  409, `No retrospective is under way in project AP: start one first.`
- **One under way that no session holds:** refused with 409,
  `Session 31 does not hold retrospective 2, work item AP-131: start the retrospective to take it over.`
- **One under way that another session holds:** refused with 409,
  `Session 31 does not hold retrospective 2, work item AP-131: session 29 holds it, so ask that session to finish or hand off.`
- **Order of the refusals,** in the record: the project, then the session (unknown,
  then ended), then the retrospective, then the fields. At the address, the body's shape
  comes first, with 400 before the sign of life; then the project, then the sign of life,
  which refuses an unknown or ended session; then the rest, after it.
- **A session taken for dead comes back with the call,** as with any call that names a
  session: when it held the retrospective and may get it back, it does, and the write
  goes through. When another session took it over since, the write is refused with the
  line of one that another session holds, and the answer has `cameBack` with `regained`
  false. In the record alone, with no sign of life before, the dead session's claim has
  lapsed, no session holds it, and the write is refused with that line.
- **A refusal adds no event** but those of the sign of life that came before it.

**Making a kind: `kind`, and `POST /projects/{project}/retrospectives/kinds`**

- **It takes** `session`, a whole number from 1, `name` and `belongs`, all three needed
  and text. A missing one, or one of another type, is refused with 400 before the sign
  of life. Nothing else is read: a field beside them is not refused.
- **A `name` or `belongs` that breaks the rules above** is refused with 400, after the
  sign of life, with the line `The kind's "name" does not fit: it is empty. Fix it and make the kind again.`
  The problem is worded as for a finding: `it is empty`,
  `it is 101 characters long and the limit is 100`, `it has a line break`,
  `it starts or ends with a space`. `name` is judged before `belongs`.
- **A name the project has already** is refused with 409, after the sign of life, after
  the fields: `Kind 3 is named "a rule with a gap" already: sort the findings under it, or choose another name.`
  The name in the line is the older kind's, as it was written.
- **It records** one `kind-created`, by the session: `kind`, the number, `name` and
  `belongs`, as given.
- **It is answered** with 200, `kind`, the new kind as in the reading below, with 0 and
  0, and `kinds`, every kind of the project. Not the retrospectives, nor the findings
  under no kind: a kind is made many times in one retrospective, and the findings would
  come back each time.

**Sorting: `sort`, and `POST /projects/{project}/retrospectives/sort`**

- **It takes** `session` and `findings`, both needed: a list of 1 to 200 entries, each
  with `item`, a work item's id, `number`, the finding's number on that work item, and
  `kind`, the kind's number, the last two whole numbers from 1. An empty list, one of 201,
  an entry with a field missing or of another type, and a `number` or a `kind` of 0,
  below 0 or with a fraction, are refused with 400 before the sign of life, as a
  `session` that is not a whole number from 1 is. Nothing else is read: a field beside
  them, in the body or in an entry, is not refused.
- **All of them are recorded, or none.** The first entry that is refused, in the order of
  the list, is the one the refusal names, and nothing is recorded.
- **The same finding twice in one list** is refused with 400, after the sign of life,
  before any entry is judged: `Finding 3 of work item AP-40 is in the list twice: list each finding once.`
- **Each entry is judged in this order,** and refused with:
  - a work item that is not the project's, or that does not exist: 404, the line of an
    unknown work item, `There is no work item XY-3: list the project's work items.`;
  - a finding the work item does not have: 404, the line of an unknown finding;
  - a withdrawn finding: 409, the line of a withdrawn finding;
  - a finding for later: 409, `Finding 2 of work item AP-40 is for later: only a fault or a rejected finding is sorted.`;
  - a kind the project does not have: 404, `There is no kind 9 in project AP: make the kind first, or read the retrospective for the kinds.`
- **A finding can be sorted again,** into another kind: the later sorting holds.
- **An entry that changes nothing,** a finding already under that kind, is left out of
  the event. When every entry changes nothing, no `findings-sorted` is added; at the
  address the call is still the session's sign of life.
- **It records** one `findings-sorted`, by the session, with `findings`: the entries that
  change a finding's kind, each `item`, `number` and `kind`, in the order of the list.
- **It is answered** with 200, `sorted`, how many findings changed their kind,
  `unchanged`, how many were under that kind already, `kinds` and `unsorted`, as in the
  reading: the next findings to sort, so that no read is needed between two sortings.
  Not the retrospectives.
- **What it may cost:** the sorting reads the project's events once, for every entry
  together: the work items, the findings with their outcome now, their kinds now, and
  the project's kinds. Never once for each entry: the reads of `Findings`, which go
  through the log for each work item, are not called for each entry. Its answer reads
  them once more, for `kinds` and `unsorted`.

**What a sorting does to the counts**

- **A fault rejected after it was sorted** stays under its kind, and counts as rejected
  there.
- **A finding withdrawn after it was sorted** leaves every count and every list: it is
  taken as never recorded.
- **A finding recorded after a sorting** is under no kind, until it is sorted.

**The reading** gains two keys beside `retrospectives`, at `GET` and in the answer of the
start. The answers of `kind` and `sort` have some of them, as above.

- **`kinds`:** every kind of the project, in the order of their numbers, an empty list
  when there is none. Each has `number`, `name`, `belongs`, `faultsCaught`, the faults
  under it now, and `findingsRejected`, the rejected findings under it now: the names the
  week rows and the rows of faults by work item give the same counts.
- **`unsorted`:** `findings`, the findings to sort that are under no kind, oldest first,
  at most 200; and `rest`, how many more there are, 0 when none. Oldest is by the log's
  order of their `finding-recorded`, so two of one moment come in the order recorded.
- **A finding in `unsorted`** has `item`, `number`, `at`, `foundBy`, `text`, and
  `countsAgainst` for a fault or `rejected` set to true for a rejected one. Not its runs,
  nor its models.
- **What it may cost:** one read of the project's events for the kinds, the sortings and
  the findings together, never one for each work item or each finding. Only the
  retrospective's addresses read it, and since AP-126 the briefing's two addresses, for
  the suggestions still watched; since AP-128 the Quality page reads it.
- **AP-124 adds `due` to `GET`,** and gives the start none, since one is under way after
  it. For the same reason `kind` and `sort` answer no `due`.

**The two kinds of event**

| Kind | Added when | Details |
| --- | --- | --- |
| `kind-created` | a kind of fault is made | kind, its number within the project; name; belongs |
| `findings-sorted` | findings change kind | findings: a list, each with item, number and kind |

- **Neither is in a work item's history:** neither has `item` or `cause` among its
  details, the two keys a history reads.
- **Neither is an entry of the Activity feed, nor sends anything on Telegram,** until
  AP-128, which gives the feed its line for a sorting. Since AP-128 `findings-sorted` is
  an entry of the feed and `kind-created` is not; neither is sent on Telegram.
- **Search, the briefing, the totals, the Quality page and the counts of findings** read
  neither. Since AP-126 the briefing's two addresses read both, for the kind's name and
  the figure of a suggestion still watched, and since AP-128 the Quality page reads the
  kinds through the reading. A finding's own answer, on the Item page and in `look_up`, gains no kind. The
  reviewer of the code checks it, by searching `src/` for the two kinds.

**The tool `retrospective`**

- **It gains three fields,** all optional, with these descriptions word for word:
  `name`, "For kind: what went wrong, not where, in a few words on one line, with no full
  stop."; `belongs`, "For kind: which faults belong under it, in one sentence on one
  line."; and `findings`, "For sort: up to 200 findings, each with its work item, its
  number and its kind.". `findings` is a list of any length of objects with `item`, text,
  and `number` and `kind`, whole numbers from 1.
- **Each action sends its own fields alone:** `kind` sends `session`, `name` and
  `belongs`; `sort` sends `session` and `findings`. A field an action needs and the call
  lacks is left out of the body, and the address refuses it with 400, which the tool
  answers as any refusal.
- **A field of the wrong type,** such as a `number` that is text or of 0, or a `findings`
  that is not a list, is refused by the tool's input schema, as for every tool, before
  any call of the API. The MCP library refuses it before the portal's handler runs, so
  nothing is recorded: no `tool-call-measured` and no sign of life, as for every tool. An empty list and
  one of more than 200 entries are not refused by the schema: the address refuses them
  with 400.
- **`action`'s description** becomes "start, read, kind or sort", and the tool's
  "Start, take over or read a retrospective, make kinds of fault and sort findings into
  them." Since AP-126 both name `suggest` and `state` too, in its block below.
- **An action that is not known** is answered as before, with the new list:
  `No action "stop": the actions are start, read, kind and sort.` Since AP-126 with
  `suggest` and `state`.
- **What `kind` answers** is one line, `Kind 4 made: a rule with a gap.`, then the
  section "Kinds of fault" alone. The line is `Kind `, the number, ` made: `, the name,
  and a full stop unless the name ends with one.
- **What `sort` answers** is one line, then the sections "Kinds of fault" and "Findings
  under no kind", with no "Retrospectives". The line is
  `3 findings sorted.`, `1 finding sorted.` or `0 findings sorted.`, followed, when some
  were under that kind already, by ` 2 were under that kind already.` or
  ` 1 was under that kind already.`
- **The reading's text** gains two sections after "Retrospectives", for `read` and
  `start`; `kind` and `sort` write some of them, as above. Since AP-126 the section
  "Suggestions" stands between the two:

  ```
  Retrospectives:
  - Retrospective 1, AP-130, by session 24: started, held by session 31.
  Kinds of fault:
  - Kind 1, a rule with a gap (12 faults caught, 1 finding rejected): a rule that leaves a case unsaid
  - Kind 2, a test that cannot fail (1 fault caught, 0 findings rejected): a test that passes with the rule taken out
  Findings under no kind, 730 in all, the oldest 200 here:
  - AP-40 finding 3, fault, found by reviewer, counts against main: The refusal's status is not named.
  - AP-40 finding 4, rejected, found by tester: The page has no title.
  ```

  - **`belongs` is written as given,** with nothing added after it, so a full stop is
    there only when it has one.
  - **The counts' words:** `0 faults caught`, `1 fault caught`, `2 faults caught`;
    `0 findings rejected`, `1 finding rejected`, `2 findings rejected`.
  - **The header of the findings:** `Findings under no kind: none` when there are none;
    `Findings under no kind, 12 in all:` when all are listed; and
    `Findings under no kind, 730 in all, the oldest 200 here:` when `rest` is more than 0.
    The count in all is the listed ones and `rest` together.
  - **With no kind,** the section reads `Kinds of fault: none`.
  - **A finding's line** is `- `, its work item, ` finding `, its number, `, `, then the
    outcome and the sides as `look_up` writes them after the number,
    `fault, found by reviewer, counts against main` or `rejected, found by tester`, then
    `: ` and its text as recorded.

**The other docs**

- [The records](records.md): the two kinds of event, and the kind of fault among the
  things recorded.
- [The API](api-and-mcp.md): the tool's two actions, and the two addresses.
- [Review findings](review-findings.md): a finding to sort has a kind, read only by the
  retrospective.
- [The texts](texts.md): a kind's name and what belongs under it, as one line each, and
  the two fields in its table of where the guidance is carried.

**Tests to have**

- Record: a kind is made with number 1, then 2, with its `kind-created` word for word,
  by the session; XY's first kind is 1 while AP has two.
- Record: each rule of `name` and of `belongs` refused, each with its line, and nothing
  added; `name` judged first when both break a rule; 100 and 500 characters pass.
- Record: a name the project has already, in another case, is refused with the older
  kind's name in the line; the same name in XY is not; a name that differs by a full
  stop is made.
- Record: `kind` and `sort` each refused with no retrospective, with the newest closed,
  with it archived, while another session holds it, and while none holds it; nothing
  added after each.
- Record: the order of refusals: an unknown project, an unknown session, an ended
  session, each before the retrospective is read; a retrospective not held before a
  name that does not fit, and before a list with a finding twice; a `belongs` that does
  not fit before a name that is taken; nothing added after each.
- Record: the line for a retrospective another session holds, and the one for none.
- Record: a finding for later rejected afterwards is sorted, and counts as rejected.
- Record: the session that took it over makes a kind and sorts.
- Record: a dead session that held it, with no sign of life before, is refused.
- Record: sorting three findings of two work items adds one `findings-sorted` with the
  three, in the order of the list, and the reading's counts follow.
- Record: each refusal of an entry, with its line: a work item of XY, an unknown work
  item, an unknown finding, a withdrawn finding, a finding for later, a kind of XY's
  only, an unknown kind; refused when it is the third entry, and nothing added.
- Record: the same finding twice is refused when the first entry of the list is refused
  too, for an unknown finding; an entry judged before its kind; of two entries refused,
  the first named.
- Record: a finding sorted again holds its later kind, and the counts move with it.
- Record: an entry already under its kind is left out of the event; a call with only
  such entries adds nothing, and answers `sorted` 0 and `unchanged` with their count.
- Record: a fault rejected after it was sorted counts as rejected under its kind; a
  finding withdrawn after it was sorted leaves the counts; a finding recorded after a
  sorting is under no kind.
- Record: `sort` answers `sorted` and `unchanged`; `kind` the new kind with 0 and 0.
- Record: `unsorted` oldest first, findings of open, done and archived work items and of
  the retrospective's own work item, no finding for later and no withdrawn one; 201
  findings give 200 and `rest` 1; after the oldest 200 are sorted, the 201st is listed
  and `rest` is 0; two findings of one moment in the order recorded.
- Record: a finding in `unsorted` key by key, a fault and a rejected one.
- Record: neither event is in a work item's history, nor an entry of the feed.
- API: both addresses, each status above: 400 before the sign of life for a body that
  does not fit, 400 after it for a name that does not fit and for a finding listed
  twice, 404 and 409 for an entry; the answer's keys, key by key; the start's and
  `GET`'s answers with `kinds` and `unsorted`; `kind` with no `unsorted` and no
  `retrospectives`, `sort` with no `retrospectives`; a number of 0 in an entry, an
  empty list and 201 entries, each 400 and no sign of life; a field beside the others
  not refused; a dead session that held it and comes back with `sort`: 200, and
  `cameBack` with `regained` true; one that another session took it over from since:
  409 with the line of one that another session holds, and `cameBack` with `regained`
  false.
- MCP: `kind` and `sort` with their whole answers word for word; each wording of the
  sort's line; the kind's line with a name that ends with a full stop; the reading's
  text with no kind and no finding, with all listed, and with `rest` more than 0; an
  action that lacks its field answered with the 400's line; a `number` given as text,
  refused by the schema with nothing recorded; 201 entries
  passed on to the address and answered with its 400; a dead session's line before the
  answer of `kind` and of `sort`; the tool's description, `action`'s and the three new
  fields' word for word; the unknown action's new line.
- Older tests that break: `test/api/retrospectives.test.ts` and
  `test/mcp/retrospective.test.ts`, which compare whole answers of the reading and the
  line of an unknown action and the tool's description.

### Suggestions, their states and their figure (AP-126)

Settled on 2026-12-06. AP-126 lets the session that holds the retrospective make
suggestions and set their states, adds the suggestions with their figures to the
reading, and lists the ones still watched in the briefing. The skill that makes and
judges them is AP-127's, and the Quality page's table of suggestions AP-128's; since
the split of AP-128, AP-142's.

**A suggestion**

- **Its number** is counted within its project, from 1, in the order they were made. It
  never changes, and no number is used twice. AP and XY can each have a suggestion 1.
- **It is made by the retrospective under way,** whose number it keeps, whichever session
  held it then. It belongs to the project: a later retrospective sets its state.
- **Its `text`,** what to change in how the agents work: text, not empty, at most 500
  characters, with no line break, judged in that order. The rules of a finding's `text`
  and of a kind's `belongs`.
- **Its kind** is one kind of fault of the project, by its number.
- **Two suggestions may have the same text,** in one retrospective or in two: nothing
  compares them.
- **Its state** is one of `made`, `in-effect`, `helped` and `withdrawn`. It is `made` when
  made.
- **The moves:** `made` to `in-effect` or to `withdrawn`; `in-effect` to `helped` or to
  `withdrawn`; `helped` to `withdrawn`. `withdrawn` is the end. Any other move is
  refused, a move to the state it has already included.
- **A later retrospective judges it,** as the design agreed: `in-effect` or `helped` to
  `helped` or to `withdrawn` is refused while the retrospective under way is the one
  that put it into effect. `made` to `withdrawn` is not a judgement, and the
  retrospective that made it may do it.
- **"Still watched"** means in the state `in-effect`.

**Who may write**

- **`suggest` and `state` need a retrospective under way, held by the session that
  calls,** with the refusals of AP-125, their lines word for word and their order: no
  retrospective under way, one that no session holds, one that another session holds;
  a session taken for dead as there. The project, then the session, then the
  retrospective, then the rest.
- **A refusal adds no event** but those of the sign of life that came before it.

**Making one: `suggest`, and `POST /projects/{project}/retrospectives/suggestions`**

- **It takes** `session`, a whole number from 1, `text`, text, and `kind`, a whole number
  from 1, all three needed. A missing one, or one of another type, or a number of 0,
  below 0 or with a fraction, is refused with 400 before the sign of life. Nothing else
  is read.
- **A `text` that breaks the rules** is refused with 400, after the sign of life, with
  `The suggestion's "text" does not fit: it is empty. Fix it and make the suggestion again.`
  and the problem worded as for a kind.
- **A kind the project does not have** is refused with 404, with the line of AP-125,
  `There is no kind 9 in project AP: make the kind first, or read the retrospective for the kinds.`
- **The fourth suggestion of one retrospective** is refused with 409:
  `Retrospective 2 has made 3 suggestions already, the most one retrospective makes.`
  Every suggestion it made counts, whatever its state now, a withdrawn one included.
- **Their order:** the text, then the kind, then the count, as a kind's fields come
  before the name taken in AP-125.
- **It records** one `suggestion-made`, by the session: `suggestion`, the number,
  `retrospective`, the number of the one under way, `kind` and `text`, as given.
- **It is answered** with 200, `suggestion`, the new one as in the reading below, and
  `suggestions`, every suggestion of the project. Not the retrospectives, the kinds or
  the findings under no kind.

**Setting its state: `state`, and
`POST /projects/{project}/retrospectives/suggestions/{suggestion}/state`**

- **It takes** `session`, a whole number from 1, and `state`, one of `in-effect`,
  `helped` and `withdrawn`, both needed. With `in-effect` it takes `commit` and no `why`;
  with `helped` or `withdrawn` it takes `why` and no `commit`. All of that is judged
  before the sign of life, and refused with 400 and the line of input that does not fit,
  `The input does not fit at "<field>": <problem>. Fix it and call again.`, as at every
  address. Nothing else is read. The problems that are the portal's own, word for word:
  - `in-effect` with no `commit`: at `commit`, `in-effect takes the commit that put it into effect`;
  - `helped` or `withdrawn` with a `commit`: at `commit`, `only in-effect takes a commit`;
  - `helped` or `withdrawn` with no `why`: at `why`, `helped and withdrawn take why`;
  - `in-effect` with a `why`: at `why`, `in-effect takes no why`.
  A missing field, a field of another type and a `state` of `made` or another word get
  zod's own problem, as at every address. When two apply, the one that comes first in
  this list is named, after zod's own.
- **`commit`** is the id of the commit that put the change into effect: 40 characters,
  each a digit or a letter from a to f, as the repository's address takes it. It is
  refused with 400 before the sign of life, with that address's problem, word for word:
  `a commit's id is 40 characters, each a digit or a letter from a to f`. The two
  addresses share that rule. The portal does
  not ask whether it knows the commit: the hook of git may report it later.
- **`why`,** one line that says why it helped or was withdrawn: the rules of `text`,
  judged after the sign of life, with
  `The suggestion's "why" does not fit: it is empty. Fix it and set the state again.`
- **The suggestion in the address that is not a whole number from 1,** such as `abc`,
  `0` or `007`, is refused by the address with 404, after the sign of life and before the
  record is called, as a finding's number in its address is:
  `There is no suggestion abc in project AP: read the retrospective for the suggestions.`,
  with the text as given. So it comes before a retrospective that is not held.
- **A suggestion the project does not have** is refused with 404 by the record, after the
  retrospective is judged, with the same line and its number.
- **A move that is not allowed** is refused with 409:
  `Suggestion 7 cannot go from helped to in-effect: made goes to in-effect or withdrawn, in-effect to helped or withdrawn, helped to withdrawn, and withdrawn is the end.`
  The two states are written as in the answer.
- **Their order:** the suggestion, then `why`, then a judgement by the retrospective that
  put it into effect, then the move. The suggestion comes first because the address
  names it, as a work item named in an address is judged before the body's fields.
- **A judgement by the retrospective that put it into effect** is refused with 409:
  `Suggestion 7 was put into effect by retrospective 2, which is under way: a later retrospective judges it.`
- **Any suggestion of the project** may be set, made by this retrospective or an older
  one.
- **It records** one `suggestion-state-set`, by the session: `suggestion`, `state`, and
  `commit` or `why`, as given.
- **It is answered** with 200, `suggestion`, as in the reading, and `suggestions`.

**The figure** of a suggestion that was in effect:

- **It took effect** at its `suggestion-state-set` to `in-effect`. "Before" and "after"
  go by the log's order, as AP-124's mark does.
- **The work items counted** are those of the project of any kind, a defect included,
  and any status, but the work items of any retrospective, as AP-124 leaves them out.
  They are left out first, and the last 10 are taken from the rest.
- **Before:** the last 10 work items whose `item-finished` comes before it took effect,
  in the log's order, or all of them when there are fewer. `workItems`, how many, and
  `findings`, the findings under the suggestion's kind on them now.
- **After:** the work items whose first `item-claimed` comes after it took effect, and so
  their `item-finished` too, whatever its state now: "finished since", as the design
  agreed. The first claim, not the creation: a work item created before and first
  claimed after is in it. A work item claimed before and finished after is in neither
  part. `workItems`, `findings` as above, and `unsorted`, the findings to sort on them
  that are under no kind now.
- **"Findings under its kind"** are the faults and the rejected findings under it, as the
  design agreed: a kind can be about reports that were wrong as well as about faults.
- **It is worked out each time it is read,** from the findings and kinds now: a finding
  sorted later changes the figure of every suggestion its work item stands in.
- **A suggestion never in effect,** made and then withdrawn or still made, has no figure.

**The reading** gains `suggestions` beside the keys of AP-123 to AP-125, at `GET` and in
the answer of the start:

- **Every suggestion of the project,** in the order of their numbers, an empty list
  when there is none.
- **Each has** `number`, `retrospective`, `kind`, `text`, `state`; `commit` when it was
  put into effect; `why` when it was judged helped or withdrawn, the newest; and
  `figure` when it was in effect, with `before`, `{ workItems, findings }`, and `after`,
  `{ workItems, findings, unsorted }`. The answer holds counts, never a rate: the text
  divides. Since AP-248 a withdrawn suggestion has no `figure`, and a judged one has
  `figureJudged`: "The figure as judged, in the answers and the agents' text (AP-248)".
- **Each has `kindName`** too, the name of its kind, so that a line can name it.
- **What it may cost:** the suggestions and their figures join the one read of the
  project's events that AP-125's kinds and findings make. The reading's other reads,
  the retrospectives and the due, stay as they are: one more read, never one for each
  suggestion or work item.

**The briefing** gains `suggestionsWatched` beside `retrospective`, in the answer of `lead`
and of `GET /projects/{project}/briefing`, absent when no suggestion is in effect:

- **The suggestions in effect,** in the order of their numbers, each with every key it
  has in the reading.
- **The two addresses add it,** as AP-124's `retrospective`: the record's `Briefings`
  stays as it is, and the Activity and Project pages do not pay for it.
- **What it may cost:** one read of the project's events more, for the briefing's two
  addresses alone.
- **Measured on 2026-12-06,** on a copy of this build's record, 25,985 events of AP and
  no suggestion yet: the read for the briefing took about 5 ms, after a first call of
  32 ms, and the reading's read of the kinds, the suggestions and the findings under no
  kind about 5 ms too. With suggestions in effect it reads the same events once.

**The two kinds of event**

| Kind | Added when | Details |
| --- | --- | --- |
| `suggestion-made` | a suggestion is made | suggestion, retrospective, kind, text |
| `suggestion-state-set` | a suggestion's state is set | suggestion, state, and commit or why |

- **Neither is in a work item's history,** and neither is an entry of the feed or sends
  anything on Telegram until AP-128. Search, the totals and the Quality page read
  neither. Since AP-142 both are entries of the feed, neither is sent on Telegram, and
  the Quality page reads the suggestions through the reading: "The Quality page and the
  feed, second part (AP-142)". The reviewer of the code checks it, by searching `src/` for the two kinds.

**The tool `retrospective`**

- **It gains six fields,** all optional, with these descriptions word for word:
  `text`, "For suggest: what to change in how the agents work, in one sentence on one
  line."; `kind`, "For suggest: the number of the kind of fault it should bring down.";
  `suggestion`, "For state: the suggestion's number."; `state`, "For state: in-effect,
  helped or withdrawn."; `commit`, "For state in-effect: the id of the commit that put it
  into effect, 40 characters."; and `why`, "For state helped or withdrawn: why, in one
  line.". `kind` and `suggestion` are whole numbers from 1, the others text. `kind` is a
  field of its own: AP-125's `findings` holds its kinds inside its entries.
- **Each action sends its own fields alone:** `suggest` sends `session`, `text` and
  `kind`; `state` sends `session`, `state`, `commit` and `why`, to the address of the
  suggestion in `suggestion`. A `state` call with no `suggestion` is refused by the tool
  itself, before any call of the API, with
  `The action state needs "suggestion": the number of the suggestion to set.` As for an
  unknown action, one `tool-call-measured` is added and no sign of life.
- **`action`'s description** becomes "start, read, kind, sort, suggest or state", and the
  tool's "Start, take over or read a retrospective, make kinds of fault and sort
  findings into them, and make and judge suggestions."
- **An action that is not known:**
  `No action "stop": the actions are start, read, kind, sort, suggest and state.`
- **What `suggest` answers:** `Suggestion 7 made, about kind 1, a rule with a gap.`, then
  the section "Suggestions". The line ends with the kind's name and a full stop unless
  the name ends with one.
- **What `state` answers:** `Suggestion 7 is in effect now.`, `Suggestion 7 is helped
  now.` or `Suggestion 7 is withdrawn now.`, then the section "Suggestions".
- **The section "Suggestions"** comes after "Kinds of fault" and before "Findings under no
  kind" in the reading's text, and alone after the line of `suggest` and of `state`.
  `Suggestions: none` when there is none. Each suggestion is one line, and a second when
  it has a `why`:

  ```
  Suggestions:
  - Suggestion 7, by retrospective 2, kind 1, in effect with commit 1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b (2.1 for each work item before, 0.8 after, on 5 work items): The brief says what a missing field gets.
  - Suggestion 8, by retrospective 2, kind 3, withdrawn (no work item before, none after yet, when judged): Each test of a refusal checks the events.
    Why: The rule was a copy of one the developer has already.
  ```

  - **The state's words:** `made`, `in effect with commit <id>`, `helped with commit <id>`,
    `withdrawn`. A withdrawn one that was in effect has no commit in its line, and keeps
    its figure: since AP-248 its figure as judged, in place of the figure now.
  - **The figure in brackets,** only when it has one; a made one has no brackets. Since
    AP-248 a judged suggestion's brackets say `when judged`, and a helped one's `now`
    too: "The figure as judged, in the answers and the agents' text (AP-248)". Before:
    the findings divided by the work items, rounded to one figure after the point with
    halves rounded up, as `Math.round(findings * 10 / workItems) / 10` written with one
    figure after the point, so `2.0` and not `2`; then ` for each work item before`; or
    `no work item before` when there are none. After: `, ` and the same figure, then ` after, on 5 work items`, with
    `on 1 work item` for one; or `, none after yet` when there are none. Then, when
    `unsorted` is more than 0, `, 2 findings not sorted yet`, or `1 finding`.
  - **The text** ends the line as given.
  - **The `why`** is the second line, two spaces, `Why: `, and the text as given.
- **The briefing's text,** after the line of AP-124 when there is one, and in its place
  when there is none:

  ```
  Suggestions still watched:
  - Suggestion 7, a rule with a gap (2.1 for each work item before, 0.8 after, on 5 work items): The brief says what a missing field gets.
  ```

  The kind's name in place of its number, the figure as in the reading, and no line at
  all when `suggestionsWatched` is absent. It is written whether AP-124's switch is on
  or off: the list sends no agent to a skill that does not exist yet.

**The other docs**

- [The records](records.md): the two kinds of event, and the suggestion among the things
  recorded.
- [The session exchange](session-exchange.md): the briefing's list of suggestions still
  watched.
- [The API](api-and-mcp.md): the tool's two actions, the two addresses, and the
  briefing's new key.
- [The texts](texts.md): a suggestion's text and why, as one line each, and the tool's
  two fields in its table.

**Tests to have**

- Record: suggestions numbered 1, 2, 3 with their `suggestion-made` word for word; the
  fourth of one retrospective refused, also when one of the three is withdrawn; the next
  retrospective makes three more, numbered 4 to 6; XY's first is 1.
- Record: each rule of `text` with its line; an unknown kind and a kind of XY's only;
  their order: a text that does not fit before an unknown kind, an unknown kind before
  the fourth.
- Record: `suggest` and `state` refused with none under way, the newest closed, archived,
  held by another session and held by none, and by a dead session that held it, with no
  sign of life before; the order: project, session, retrospective, then the text or the
  suggestion.
- Record: a judgement by the retrospective that put it into effect refused, `helped` and
  `withdrawn` alike; `made` to `withdrawn` by the retrospective that made it allowed.
- Record: every allowed move, each with its event word for word, across two
  retrospectives; every move refused,
  `made` to `helped`, `in-effect` to `in-effect`, `withdrawn` to each, `helped` to
  `in-effect`; with nothing added.
- Record: an unknown suggestion; `why` that does not fit, before a move that is refused.
- Record: a state set on a suggestion of an older retrospective.
- Record: the figure: before with 12 work items finished before it took effect counts the
  last 10; with 3, the 3; with none, 0 and 0; a retrospective's work item among the last
  finished, left out before the 10 are taken; after counts a work item claimed and
  finished after it took effect, and not one claimed before and finished after; one
  created before and first claimed after is in after; a rejected finding under the kind
  counts beside the faults; `unsorted` counts the findings under no kind on the after
  work items only; a finding sorted later moves the figure; a defect counts.
- Record: a suggestion withdrawn after it was in effect keeps counting after, and
  since AP-248 has its figure as judged and no figure now; one withdrawn from made has
  no figure.
- Record: every event of one moment, so that only the log's order tells before from
  after.
- Record: the suggestions in the order of their numbers, key by key, with `commit` and
  `why` present and absent.
- Record: the suggestions in effect for the briefing, key by key, with their kind's name
  and figure; none when every suggestion is made, helped or withdrawn.
- Record: neither event in a work item's history, nor an entry of the feed.
- API: both addresses, each status above, each 400 before the sign of life (a `state` of
  `made`, `commit` beside `why`, a `commit` of 39 characters, a `kind` of 0) and each
  after it; the answers' keys; `suggestions` at `GET` and in the start's answer;
  `suggestionsWatched` in the briefing of `lead` and of `GET .../briefing`, present and
  absent; a suggestion in the address that is `abc` or `007`, refused also while the
  retrospective is not held; each of the four lines of the portal's own on `state`'s
  fields; a field beside the others not refused; a dead session that held it and comes
  back with `suggest`, 200 with `cameBack` and `regained` true, and one taken over from
  since, 409 with `regained` false.
- MCP: `suggest` and `state` with their whole answers word for word, the three lines of
  `state`, and `suggest`'s line with a kind's name that ends with a full stop; each
  wording of the figure, a half rounded up and a whole number as `2.0`; each state's
  words, a withdrawn one that was in effect with no commit; the second line of `why`;
  `Suggestions: none`; a dead session's line before the answers of `suggest` and
  `state`; `suggest` with no `text`, answered with the 400's line; the reading's text with the
  section in its place; the briefing's list with AP-124's switch off and with it on, after
  the due line and alone; a `state` with no `suggestion`, refused with no call of the
  API; the descriptions and the unknown action's line word for word.
- Older tests that break: those that compare a whole answer of the reading, of the start
  or of the briefing, and the tool's description and unknown action, in
  `test/api/retrospectives.test.ts`, `test/api/fault-kinds.test.ts`,
  `test/api/retrospective-due.test.ts`, `test/mcp/retrospective.test.ts`,
  `test/mcp/fault-kinds.test.ts` and `test/mcp/retrospective-lines.test.ts`.

### The Quality page and the feed, first part (AP-128)

Settled on 2026-12-06. AP-128 shows on the Quality page what AP-123 to AP-125 built, and
gives the feed its line for a sorting. It was built while AP-126 was, so it reads only
what the reading had then. The suggestions, their table and their lines in the feed,
and each retrospective's summary, which the reading does not hold yet, come with AP-142,
the second part, after AP-126: their places are named below. It changes nothing under
`src/record/` but the feed, and nothing under `src/api/` or `src/mcp/`.

**What the page reads**

- **The Quality page reads `GET /projects/{project}/retrospectives`,** with no
  `session`, once, after the totals were found. A `days` that is refused and a project
  that does not exist are answered as before, and the reading is not asked for. Any
  answer of the reading but 200 is a fault of the portal, as for every page's read.
- **`QualityPage` gains `retrospectives`,** the reading, of a type of its own in a new
  file, `src/pages/retrospectives-answer.ts`: `retrospectives`, `kinds`, `unsorted` and
  `due`, as the address answers them, and since AP-142 `suggestions` and each
  retrospective's `summary`. The page reads no key of an unsorted finding but
  their count.
- **The reading is not cut by the period.** It holds everything since the project
  began, with the period of 7 days, of 30 days or everything alike.
- **What it may cost:** the address reads the project's events three times, as its code
  is: for the retrospectives and their claims, for the kinds with the sortings and the
  findings, and for the due. AP-128 changes none of it. `tools/time-answers.sh` gains
  the answer `retrospectives`, at `/retrospectives`, after `totals`. Measured with it on
  2026-12-06, on a copy of this build's record of 26,354 events, the middle of five:
  `retrospectives` took 0.008 seconds, beside 0.099 seconds for `totals`. AP-128 asks no aim of time of it; AP-132, the Quality page in
  0.3 seconds, holds the page's aim and now has this answer to count too.

**The section "Retrospectives"**

It is the eighth section of the page, after "Faults by work item" and before "Defects",
and it is always there. It is the one section that is not a single table: it has two
tables, a heading of its own for the second, and three lines. Since AP-142 it has three
tables and two headings of their own: "The Quality page and the feed, second part (AP-142)". Since AP-251 it has four tables and three headings of their own: "The work after each retrospective: the address and the table (AP-251)". In this order:

1. **The heading** "Retrospectives", a heading of the page's sections.
2. **One line, muted:** "Over everything, whatever the period shown above." It is there
   for every period, everything included.
3. **The line of the due,** not muted, one of these four, each ending with a full stop:
   - Due, from `due`: "A retrospective is due: " and the signs in words, as "Due, and how
     an agent is told (AP-124)" writes them, then " since retrospective 3" or " since
     the project began", such as "A retrospective is due: 100 work items were finished
     and 10 defects got their cause since the project began." The counts are written as
     the agents' text writes them, with no thousands separated, so that the words are
     the same in every place: "1204 work items were finished".
   - Under way and held: the last entry of `retrospectives`, when its `status` is
     `started` and it has `heldBy`: "Retrospective 4 is under way, held by session 30."
   - Under way and not held, the same with no `heldBy`: "Retrospective 4 is under way
     and not held."
   - Neither: "No retrospective is due."

   Only the last entry can be under way, as "Started, taken over and closed (AP-123)"
   says. An older one brought back is `started` too, and is not under way: it shows in
   the table alone. The answer cannot give a `due` while the last entry is `started`.
   The line names a session as text, with no link: the Session page is not built,
   AP-22.
4. **The table of retrospectives,** one row for each entry of `retrospectives`, in its
   order, the order of their numbers. With none, the line "No retrospective yet.",
   muted, in place of the table, as every empty section of the page has its line.

   | Column | What it holds |
   | --- | --- |
   | Number | `number`, a figure, standing right. |
   | Work item | `item`, linked to its Item page. The answer has no title, and the title is "Retrospective 3", which the column Number says. |
   | Started by | "session 12", from `session`, as text. A session that took it over is not here but in Status. |
   | Started | `startedAt`, as the pages write a time. |
   | Status | `status` as a mark, as the column Done of "Faults by work item" writes it: "started", "done" or "archived". For "started", a line of its own follows, muted: "held by session 30", from `heldBy`, or "not held" with none. `open` is a case the answer cannot give, since a retrospective's work item is claimed as it is created; the page writes the mark "open", with no line under it. |

   - **A retrospective's number,** in the column and in the lines, is written with no
     thousands separated, as the agents' text writes it.
   - Since AP-142 a column Summary follows Status: "The Quality page and the feed,
     second part (AP-142)".
5. **Since AP-142, the table of suggestions** stands here, under its own heading, as
   that block says.
6. **The heading "Kinds of fault",** one level below "Retrospectives".
7. **The table of kinds,** one row for each entry of `kinds`, ordered by `name`, as text
   is ordered in the answer, one code unit after another: "Reviewer" before
   "developer". Two kinds of a project do not have the same name. It is the one table of
   the page that is not in the order of its answer, which gives the kinds by number.
   With none, the line "No kind of fault yet.", muted, in place of the table.

   | Column | What it holds |
   | --- | --- |
   | Kind | `name`. |
   | What belongs under it | `belongs`. |
   | Faults caught | `faultsCaught`, a figure. |
   | Findings rejected | `findingsRejected`, a figure. |

   - **A count of nothing reads "0":** a kind made and not used yet is known, and not
     missing data.
   - **The last row is the sums,** when there is at least one row, as the last row of
     "Faults by work item" is: "All" in Kind, as words; "1 kind" or "12 kinds" in What
     belongs under it; and the sums of the two counts.
   - **The counts and the sums have their thousands separated,** as every count of the
     page.
8. **One line, not muted, after the table or the line in its place:** "Findings under
   no kind: 893." The count is the number of `unsorted.findings` and `unsorted.rest`
   added up, with its thousands separated: "Findings under no kind: 1,204." With 0:
   "Findings under no kind: none." It counts the faults and the rejected findings
   alike, as the reading lists them.

- **What is muted:** the line of the period, "No retrospective yet.", "No kind of fault
  yet." and the line under "started", each as the page's other muted lines are. The
  line of the due and the line of the findings under no kind are not.

**The feed's line for a sorting**

- **`findings-sorted` becomes an entry of the feed,** `what` `findings-sorted`, with
  `session`, the session that sorted; `findingCount`, how many entries the event's
  `findings` has; and `kindCount`, how many kinds those entries name, each counted once.
  The entry does not carry the event's list. It has no `item`, no `itemTitle` and no
  place. This takes back, for this kind, "Neither is an entry of the Activity feed" in
  the block of AP-125; `kind-created` stays out of the feed.
- **The event is never empty,** since AP-125 adds it only when a finding changes kind,
  so `findingCount` is 1 or more, and so is `kindCount`. A sorting takes at most 200
  findings, so neither count reaches a thousand: a case the answer cannot give.
- **Its sentence on the Activity page** names no work item and has no link: "sorted 1
  finding into 1 kind of fault", "sorted 3 findings into 1 kind of fault", "sorted 12
  findings into 3 kinds of fault". Its mark is "change", grey, as "put 3 work items
  first in the open work" has.
- **It is in no work item's history,** as before: the event names no `item` and no
  `cause`.
- **It is not sent on Telegram:** `src/telegram/project-pass.ts` sends only the kinds it
  lists, and this one is not added. A test pins it.
- **It counts among the feed's 50 entries,** as every entry does.

**What else changes, and what does not**

- **The Activity answer's type** gains the entry, in `src/pages/activity-answer.ts`.
- **[The API](api-and-mcp.md):** the row of `findings-sorted` in the table of the
  feed's entries; the list of the keys an entry may have gains `findingCount` and
  `kindCount`; the line on an entry with no `item` names `findings-sorted` among them.
- **[The pages](pages.md):**
  - "3. Quality" and "The Quality page, exactly" name eight sections, and say that
    "Retrospectives" is the one that is not a single table.
  - "What the feed lists" gains the sorting, and the table of marks its row "change"
    gains it, since AP-128.
  - The lines "of which kind a fault was … A finding has no kind." under the Quality
    page, false since AP-125, say that the kinds are counted over everything in
    "Retrospectives", since AP-128.
  - "Nothing is sorted or filtered on the page" and "they stand in the order of the
    answer" gain the table of kinds as their one exception, since AP-128.
- **[The records](records.md), "What the answers keep":** a line names
  `retrospectives` among the answers `tools/time-answers.sh` times, and points here for
  its figures. Its table of figures stays as it was measured.
- **The lines of AP-125's block** that say the Quality page reads neither event, and
  that the feed has no line for a sorting, were changed with AP-142, once AP-126 had
  changed that block.
- **AP-124's line** "The Quality page will pay for it when AP-128 has it read the
  reading" holds since AP-128.

**The tests**

- **Most cases come from a real record,** made by the record's calls: a retrospective
  is started, handed off, finished, archived and brought back, a kind is made and
  findings are sorted, through the addresses as AP-123 and AP-125 have them.
  `test/pages/quality-portals.ts` gains these helpers.
- **The cases of large counts are answers written by hand,** given to the view: over a
  thousand findings under no kind, and a kind with 1,000 faults caught.
- **`pageOf` of `test/pages/quality-portals.ts`** builds the page from a hand-written
  totals answer, and passes the reading of a project with nothing: no retrospective, no
  kind, no finding under no kind and no `due`.
- **A test of the reads** counts the paths the pages ask of a stand-in `RestApi`, which
  the tests do not have yet.
- **Reading the section** needs a helper that finds a part under its second heading
  and reads one table at a time: `sectionOf` finds only the page's section headings,
  and `rowsOf` would read the two tables as one.

**Tests to have**

- Page: the section after "Faults by work item" and before "Defects", for each of the
  three periods, with the muted line each time.
- Page: each of the four lines of the due, word for word: due with work items alone,
  with one defect alone, with two defects alone, and with both; since retrospective 1
  and since the project began; under way and held; under way and not held, after its
  session handed off; neither, after a retrospective was closed.
- Page: an older retrospective brought back while the newest is done: its row reads
  "started" with its muted line, and the line of the due is not "under way".
- Page: no retrospective, with its line; one; two, one done and one started; one
  archived; each column, and the muted line under "started" held and not held.
- Page: no kind, with its line; one kind with 0 and 0; three kinds made in an order
  that is not that of their names, shown by name, with "Reviewer" before "developer";
  the row of sums with "1 kind" and with "3 kinds"; a count of 1,000 by hand.
- Page: "Findings under no kind: none."; a count under 200; a count above 200, with
  `rest` above 0; a count above a thousand by hand, with the thousands separated.
- Page: what is muted, and what is not, as above.
- Page: a project that does not exist and a `days` that is refused, as before: the
  reading is not asked for, which the test of the reads sees.
- Feed: a sorting of three findings under two kinds, of three under one, and of one
  under one: the entry key by key, and the three sentences word for word with the
  mark's word.
- Feed: a sorting that changes nothing adds no event, and so no entry.
- Feed: the entry is one of the 50, and pushes the oldest out.
- Feed: the entry is not in a work item's history, and is not sent on Telegram.
- Older tests that break:
  - `test/record/fault-kinds.test.ts`, "kind-created and findings-sorted are in no work
    item's history, and no entry of the feed", which keeps its half on the history and
    on `kind-created`.
  - `test/pages/quality-faults-by-item.test.ts`, "the section stands after Finders and
    before Defects", which reads the last headings of the page.
  - The tests that build the page with `pageOf`: `quality-tables.test.ts`,
    `quality-faults-by-item.test.ts`, `quality-trends.test.ts`,
    `quality-lines.test.ts` and `findings-for-later.test.ts`, through the change to
    `pageOf` above.

### The skill and the lines in /lead (AP-127)

Settled on 2026-12-06. AP-127 writes the skill and the two lines in `/lead`. Of the
portal's code it changes only two comments, which name AP-129 in place of AP-127: the
tool's six actions are AP-123 to AP-126's.

- **The skill** is `templates/skills/retrospective/SKILL.md`, and this repository's copy
  `.claude/skills/retrospective/SKILL.md` is the same file. Its steps are those of "The
  skill" above: start, sort, judge, suggest, put into effect, close, and tell the human.
- **What it adds to those steps:**
  - Before the start, finish the work item the session holds, since a start is a claim;
    when it is not done, hand off with a note and run the retrospective in the next
    session, since no tool hands a work item back.
  - Stop and tell the human when another session holds the retrospective.
  - After a takeover, look in `git log` for commits with the work item's id and no state
    set, and put into effect or withdraw the suggestions still `made`; they count toward
    the three.
  - Use a kind there is before making one.
  - While sorting, count each kind's findings on the 10 newest work items in the list,
    and pick the kinds to suggest about by that count; with no count, by the kinds'
    counts in the reading. A sub-agent that sorts gets the rules in full and reports the
    count.
  - Never suggest a model or an effort.
  - The commit's full id from `git rev-parse HEAD`.
- **Judging:** leave a suggestion with fewer than 5 work items after it. One with no work
  item before is left in effect and named to the human, who chooses: the design does not
  judge it. Helped when the figure after is lower than before; withdrawn when it is not,
  after `git revert --no-commit` of the commit its line shows and a commit with the work
  item's id, or the change undone by hand when the revert meets later changes. A
  helped suggestion keeps its figure, and is withdrawn the same way when the figure
  after comes back to that before. The portal judges nothing: the agent reads the
  figure.
- **The two lines in `/lead`,** in both copies, at the start of "While working": tell
  the human, then run `/retrospective` before the next claim when `finish` or the
  briefing says one is due, unless the human says not now; and run it when the briefing says one is under way and
  not held, to take it over.
- **The lines of `finish` and of the briefing stay off** until AP-129, which turned them on, as the human chose:
  "Switched off until AP-127" in AP-124's block above. Until then the two lines of
  `/lead` were never reached on this build's portal.
- **The build guidelines:** a retrospective takes over the lead's count by hand, which
  holds until AP-129 runs the first one. The first one ran as retrospective 1, AP-145,
  and since AP-129 the count by hand is out of the guidelines.
- **The reading's defects with a cause and work items finished,** promised in "The tool
  and the addresses", are AP-144's: the skill reads what the reading has. Until then
  the skill writes nothing about cost and time, which "What it reads about cost and
  time goes into its summary" above asks for from AP-144 on. Since AP-144 step 7 says
  so.
- **Tests:** `test/templates/lead-skill-files.test.ts` pins that the two copies of the
  skill are the same, that both lines of `/lead` are there, and that the skill names
  each action and each field of the tool, both read from the tool's own schema.

### The Quality page and the feed, second part (AP-142)

Settled on 2026-12-06. AP-142 shows on the Quality page the suggestions that AP-126
built and each retrospective's summary, gives the feed its lines for suggestions, and
changes the older lines that AP-128 had to leave while AP-126 was being built. Where it
differs from the block of AP-128, this block holds.

**Each retrospective's summary, in the reading**

- **A retrospective in the reading gains `summary`:** the whole text of its work item's
  closing note, as recorded, present only when its `status` is `done` and the work item
  has a closing note.
- **The closing note is the one the Item page shows,** by the rule of
  [the pages](pages.md), "The description and the closing note", applied to the work
  item's history, the events that `namesWorkItem` of `src/record/work-items.ts` keeps for
  it: from its last `item-finished`, one event back, and one more when that event is a
  `cause-recorded`; the event reached gives the closing note when it is a `note-added`
  of the same session as the `item-finished`.
  - A retrospective's work item can be edited to a defect, as AP-123 allows, and then
    its finish records the note, the cause and the finish: the cause is stepped over.
  - A handoff that marks it done is told by the same rule: a note of the same session
    right before is its summary, and with none there is no `summary`.
  - A closing note of whitespace alone is taken by the portal, and is the `summary` as
    recorded.
- **`namesWorkItem` is exported** for this, and stays the one rule for which events a
  work item's history holds. The Item page's own finding of the note, in
  `src/pages/item-notes.ts`, stays as it is: the pages read nothing of the record's code.
- **Telegram finds a closing note its own way,** from the feed's next older entry, and
  does not step over a cause: [Telegram](telegram.md) has its rule, and AP-142 does not
  change it. For a defect finished with a note and a cause, Telegram sends no note and
  the summary has it.
- **It is worked out in `getAll` of the retrospectives alone,** which the reading and
  the start's answer call. The other readers of the retrospectives, the due, the
  briefing's line and the checks of a write, do not work it out.
- **What it may cost:** no read for each retrospective. `getAll` reads the project's
  events itself once, and the claims and the work items it needs read them on their own,
  as before; each retrospective's status comes from one map of the work items. A test
  counts the reads of the log: three done retrospectives cost as many as one.
- **The tool's reading text stays as it is:** the skill reads a summary on the work
  item's page.

**The section "Retrospectives", what changes**

- **The section has three tables:** the retrospectives, the suggestions and the kinds,
  and two headings of their own, "Suggestions" and "Kinds of fault", one level below
  "Retrospectives".
- **The table of retrospectives gains a column Summary,** after Status: the excerpt of
  `summary`, as the feed writes the excerpt of a note, in "Each line of the feed says
  what it is about", "The words under a sentence": the first line that is not empty,
  cut as there. The cell is empty when there is no `summary`, and when the `summary` has
  no excerpt, as one of whitespace alone.
- **The table of suggestions** stands after the table of retrospectives, or the line in
  its place, and before the heading "Kinds of fault", under its heading "Suggestions".
  With none, the line "No suggestion yet.", muted, in place of the table.
- **One row for each entry of `suggestions`,** in its order, the order of their numbers.
  The heads, in this order: Number, Suggestion, Kind, Made by, State, Commit, Before,
  After.

  | Column | What it holds |
  | --- | --- |
  | Number | `number`, a figure, standing right, with no thousands separated. |
  | Suggestion | `text`, as given. When the answer has `why`, a line of its own follows, muted: "Why: " and `why`, as given, as the agents' text writes it. |
  | Kind | `kindName`, as given. |
  | Made by | "retrospective 2", from `retrospective`, as text, with no thousands separated. |
  | State | "made", "in effect", "helped" or "withdrawn", from `state`, as plain words, not a mark. |
  | Commit | The short id of `commit`, as the pages write one, as text with no link: the reading has no address of the commit's page. Empty with no `commit`. A withdrawn suggestion that was in effect keeps its commit here: it is where its change was made. |
  | Before | From `figure.before`: the rate, then " on 10 work items", or " on 1 work item" for one; "no work item" when `workItems` is 0. Empty with no `figure`. |
  | After | From `figure.after`, the same; "none yet" when `workItems` is 0. When `unsorted` is above 0, a line of its own follows, muted: "2 findings not sorted yet", or "1 finding not sorted yet". Empty with no `figure`. Since AP-250, Before and After hold the figure as judged of a judged suggestion: "The two pages show the figure as judged (AP-250)". |

  - **The rate** is the findings divided by the work items, rounded to one figure after
    the point, halves up, by the function the agents' text uses, so "2.0" and not "2",
    and 1 finding on 4 work items reads "0.3". It stands with its count of work items, as
    every rate of a page does.
  - **Counts of work items and of findings** have their thousands separated: "on 1,204
    work items", "1,204 findings not sorted yet".
  - **`unsorted` above 0 with `after.workItems` 0** is a case the answer cannot give:
    the findings not sorted are those of the work items after. The page writes "none yet"
    alone.
  - **The page judges nothing:** no colour, no mark and no order by a figure.
- **What is muted:** "No suggestion yet.", the line "Why: …" and the line of findings not
  sorted yet, each as the page's other muted lines are.
- **`src/pages/retrospectives-answer.ts` gains `suggestions` and `summary`,** as the
  reading has them. The reading of nothing in the tests' helpers gains an empty
  `suggestions`.

**The feed's lines for suggestions**

- **`suggestion-made` becomes an entry of the feed,** `what` `suggestion-made`, with
  `session`, `suggestion`, the number, and `text`, the suggestion's text, whole. Its
  sentence: "made suggestion 7". Its second line, under the sentence as a note's is: the
  excerpt of `text`.
- **`suggestion-state-set` becomes an entry of the feed,** `what`
  `suggestion-state-set`, with `session`, `suggestion`, `state`, and `commit` with
  `in-effect`, or `why` with `helped` and `withdrawn`, each as recorded. Its sentence:
  - `in-effect`: "put suggestion 7 into effect with commit 1a2b3c4", the short id of
    `commit`, as text;
  - `helped`: "judged suggestion 7 as helped";
  - `withdrawn`: "withdrew suggestion 7".

  With `why`, its second line is "why:", muted, then the excerpt of `why`, not muted, as
  a finding's second line has "found by reviewer:" muted and then its excerpt. The
  lead word is "why:" in small letters, as the feed's other leads are; the table and the
  agents' text write "Why: " at the start of a line of its own.
- **The numbers of suggestions** are written with no thousands separated, as the agents'
  text writes them. None of the lines names a work item or has a link. Their mark is
  "change", grey.
- **Neither is in a work item's history,** as before: neither names `item` or `cause`.
- **A suggestion's `commit` is not a commit's entry:** the feed adds a commit's work
  items, session and address of its page to `commit-recorded` entries alone, so a
  suggestion put into effect with a commit the portal knows keeps its own keys.
- **Neither is sent on Telegram:** `src/telegram/project-pass.ts` sends only the kinds it
  lists, and neither is added. A test pins it.
- **Both count among the feed's 50 entries,** as every entry does.
- **`kind-created` and `retrospective-started` stay out of the feed.**

**One wording for the agents' text and the page**

- **A new module, `src/retrospective-words.ts`,** beside `src/clock-time.ts`, which both
  `src/pages/` and `src/mcp/` import, holds two functions: the signs of a due
  retrospective in words, from `{ finished?, causes?, since? }`, and the rate of a
  figure, from a count of findings and one of work items. The copy AP-128 made in
  `src/pages/retrospectives-section.ts`, and the agents' own in
  `src/mcp/retrospective-text.ts` and `src/mcp/suggestion-text.ts`, give way to it. The
  words do not change, and every test of them stays as it is. No test can see that one
  function is used: the reviewer of the code checks it.

**The older lines this changes**

- **This doc, the block of AP-123:** "A retrospective in an answer has" gains, since
  AP-142, `summary`.
- **This doc, the block of AP-125:** "AP-128 will have the Quality page read it" holds
  since AP-128; the feed's line and the readers of the two events say what holds since
  AP-128.
- **This doc, the block of AP-126:** its first lines name the table of suggestions as
  AP-142's; the readers of its two events say what holds since AP-142.
- **This doc, the block of AP-128:** the section's tables and headings, the type of the
  reading, the column Summary and the table of suggestions say since AP-142 and point
  here; its older lines left to AP-142 are changed.
- **This doc, "Where it is shown":** the row of the Quality page says it was built with
  AP-128 and AP-142, and "the first line of its summary" reads "the excerpt of its
  summary".
- **[The API](api-and-mcp.md):** two rows in the table of the feed's entries; the list
  of the keys an entry may have gains `suggestion`, `state` and `why`; the line on an
  entry with no `item` names the two; the row of `GET /projects/{project}/retrospectives`
  gains the summary.
- **[The pages](pages.md):** "What the feed lists" gains the suggestions; the table of
  marks, its row "change"; "The words under a sentence" gains the two entries, and its
  "Five kinds of entry" and "the same for all five" become seven.

**The tests**

- **From a real record,** made by the record's calls through the addresses: the
  summaries, the suggestions made and set, the figures of a few work items, and the
  feed's entries. `test/pages/quality-portals.ts` gains helpers to suggest and to set a
  state, and one that reads the rows under "Suggestions" alone.
- **Written by hand,** given to the view: a rate with a half, counts of a thousand or
  more, and numbers of a thousand or more.
- **A count of the reads of the log,** for the summary's cost, which the record's tests
  do not have yet: a stand-in or a wrapper that counts the calls of `getEvents`.

**Tests to have**

- Record: `summary` for a done retrospective with a closing note, whole; one edited to a
  defect and finished with a note and a cause; one finished by a handoff right after a
  note of its session, and one by a handoff with no note; one finished with no closing
  note; one of whitespace alone; none for one under way and for one archived; the
  start's answer has it too.
- Record: `getAll` reads the log as many times with three retrospectives done as with
  one.
- Page: the column Summary with its excerpt; empty for one under way; empty for a note
  of whitespace alone; a note whose first lines are empty gives its first line that is
  not.
- Page: the suggestions' heads word for word and in order; no suggestion, with its
  line; one made, with no figure and empty cells; one in effect with a figure, "2.1 on
  10 work items" and "0.8 on 5 work items"; "2.0" not "2"; 1 finding on 4 work items,
  "0.3"; "no work item" before and "none yet" after; "on 1 work item"; the line of
  findings not sorted yet, for 1 and for 2; one helped with its why; one withdrawn after
  it was in effect, with its commit and its figure, since AP-250 its figure as judged;
  the cells of Kind and Made by; the
  order of their numbers; numbers and counts of a thousand or more; what is muted.
- Page: the table stands after the table of retrospectives and before "Kinds of fault",
  with no retrospective too.
- Feed: each of the four sentences word for word, with the mark's word; the second line
  of a suggestion made, of helped and of withdrawn, with "why:" muted and the excerpt
  not; none for in effect; the entries key by key; not in a work item's history; not
  sent on Telegram; among the 50.
- The words of the due and the figure: the page's and the tool's lines unchanged.
- Older tests that break:
  - `test/record/suggestions.test.ts`, which pins that the two events are no entry of the
    feed.
  - `test/pages/quality-retrospectives.test.ts`: its test of the heads of the
    retrospectives, its comparisons of whole rows through `retrospectiveRowsOf`, which
    gain the column Summary, and that helper, which takes everything before "Kinds of
    fault".
  - `test/pages/quality-portals.ts`: its reading of nothing, and the readings written by
    hand, which gain `suggestions`.
  - `test/record/retrospectives.test.ts` and `test/api/retrospectives.test.ts` finish
    their retrospectives with no closing note, so they do not break.

### The defects with a cause and the work finished since the last one (AP-144)

Settled on 2026-12-06. The tool's reading gains the two parts "The tool and the
addresses" promises: the defects that got a cause and the work items finished since the
last retrospective, each work item with its cost, its working time and its findings. No
event is added: both are read from the events there are.

**Since when.** The period starts at the start of the newest retrospective that is not
under way: when one is under way, the one before it; when none is, the newest. With no
such retrospective, it starts when the project began. It runs to now. Before and after
go by the log's order, as the signs of "Due, and how an agent is told (AP-124)" are
counted, so a tie of times changes nothing.

- **So the retrospective under way reads what made it due:** the work since the one
  before it, and the work finished while it runs, by any session.
- **With none under way,** a `read` shows what the next one will read.
- **An archived retrospective is not under way:** the period starts at it when it is the
  newest. The newest brought back is under way again; an older one brought back is not,
  as "Started, taken over and closed (AP-123)" says.
- **A retrospective's own work item is left out of both lists,** the one under way among
  them, as in the signs. A defect whose cause is a retrospective's work item stays in,
  as the signs count it.

**The defects with a cause** are the work items with a `cause-recorded` event in the
period, in the order of those events. A cause is recorded only when a defect is
finished, by `finish` or by a handoff, and never for `unknown`, so a defect finished
with its cause unknown is not in the list. Each entry has:

- `item` and `title`: the defect, with its title now.
- `cause`: the id the event names.
- `causeTitle`: the title now of the work item that caused it.
- **A defect edited to another kind after its finish** stays in the list, with the
  event's cause, as the signs count it: the event stays in the log.
- **A defect whose cause was recorded more than once in the period,** which the `cause`
  address of AP-25 makes possible, is in the list once: at the place of its newest
  `cause-recorded` of the period, with the cause that event names.

**The work items finished** are those with an `item-finished` event in the period, in
the order of those events, whether `finish` or a handoff marked them done. A done work
item cannot be archived, so each is done. Each entry has:

- `item`, `title` and `kind`: the work item, with its title and kind now. `kind` is the
  work item's kind, as in every list of work items.
- `costUsd` and `workingMs`: all the money spent on it, sub-agents included, and the
  working time of the sessions that held it, inside their claims, as the Project page
  counts a done work item. Both are absent when the work item has no usage, that is
  when no run has usage on it, as the Item page then writes "no data"; the working time
  is left out then too, even when the claims would give it some.
- `faultsCaught` and `findingsRejected`: its findings that count against someone, and
  those rejected, as the kinds of AP-125 name them. A withdrawn finding and one for
  later count in neither. Each is `0` when it has none.

**No size is set on either list.** One is due after 10 work items finished or 1 defect
with a cause, so a list is short when retrospectives keep up. The first on this build
reads about 100 work items, fewer lines than the 200 findings the same reading lists.

**A REST address of its own,** so that the Quality page, which reads
`GET /projects/{project}/retrospectives` and shows neither list, does not pay for them:

- `GET /projects/{project}/retrospectives/since-last` answers `retrospective`, the
  number of the retrospective the period starts at, absent when it starts when the
  project began; `defects`; and `workItems`. Each list is `[]` when empty. Status 200.
- **It is a read like every other:** it may name its session as `?session=`, and is
  then a sign of life of that session, as "A read may name its session in the query" in
  [the API](api-and-mcp.md) says. Its refusals and their order are those of every read:
  a session that is not a whole number from 1 is refused with 400, then the sign of
  life is recorded, with its own refusals, and only then is the project read. An
  unknown project is refused with 404, with a session named or not.
- `GET /projects/{project}/retrospectives` and the answers of the six actions do not
  change, and nor do the Quality page's reads.

**The record.** A class of its own, `WorkSinceLast` in `src/record/work-since-last.ts`,
with the projects and the project readings, answers
`getOf(project)` with the same keys; `PortalRecord` gains it as `workSinceLast`. It reads
the work and the usage from the project readings, as the Project page's totals do, and
reads the log no more often for many work items than for one: a count that does not
grow with the record. An unknown project is refused with the projects' own error, and
nothing is recorded.

**The tool's text.** The reading of `start` and of `read` gains two sections, after the
suggestions and before the findings under no kind: the defects first, then the work
items. The tool reads the new address after the action's own, and only for `start` and
`read`:

- **A refused or failed first call makes no second call,** and its refusal is the
  answer, as before.
- **The second call names no session,** so it records no second sign of life. A line
  that says the session came back comes from the first call alone.
- **The tool call is measured once,** with one `tool-call-measured`, as every tool
  call is, whatever number of calls of the API it makes. With N the number of the retrospective the period starts at, "since" is "since
retrospective N", or "since the project began" when there is none, the words of the
due line.

- `Defects with a cause since retrospective N:`, then for each a line
  `- <item>, <title>: caused by <cause>, <causeTitle>.` The defect's title is written
  as it is; the cause's title ends with a full stop, added only when it has none. With
  none: `Defects with a cause since retrospective N: none`.
- `Work items finished since retrospective N, <count> in all: <money>, <time> working, <faults>, <rejected>.`
  The faults and the rejected are the sums of the whole list's. When some have no data,
  `, <n> with no data` comes after `<count> in all`, and the money and the time are the
  sums of the others. When all have no data, `, <n> with no data` is there too, and
  `<money>, <time> working` reads `no data`, as on a line: `1 in all, 1 with no data: no
  data, no fault.`
- Then for each a line `- <item>, <kind>, <money>, <time> working, <faults>, <rejected>: <title>.`
  With no data, `<money>, <time> working` reads `no data`. The title ends with a full
  stop, added only when it has none. With none:
  `Work items finished since retrospective N: none`.
- `<faults>` is "no fault", "1 fault" or "2 faults". `, <rejected>` is ", 1 rejected"
  or ", 2 rejected", and left out at `0`, with its comma.
- `<money>` and `<time>` are written as the pages write them: dollars with two decimals,
  "under $0.01" below a cent that is not zero, and a length such as 12 s, 4 min, 2 h 5
  min or 3 d 4 h, cut to whole seconds. One writer each serves the pages and the tool:
  `src/pages/money-text.ts` and `src/pages/length-text.ts` move whole to `src/`, beside
  `src/retrospective-words.ts`, which holds words the pages and the tool share. Every
  import changes with them, and no word changes.

Such as:

```
Defects with a cause since retrospective 1:
- AP-143, A test fails now and then: caused by AP-116, An answer wakes the session.
Work items finished since retrospective 1, 3 in all, 1 with no data: $4.37, 1 h 25 min working, 17 faults, 1 rejected.
- AP-126, feature, $4.12, 1 h 20 min working, 16 faults, 1 rejected: Suggestions are made and judged.
- AP-143, defect, no data, 1 fault: A test fails now and then.
- AP-145, task, $0.25, 5 min working, no fault: A note on the plan.
```

**The skill.** `/retrospective`, in both copies: its opening paragraph names the two
lists among what the reading holds, and step 7's `Checked:` also holds what the work
items finished cost and took, from the first line of that section, as "The choice of
model and effort stays with the human" asks.

**Measured.** `tools/time-answers.ts` gains the new address, as `since-last` beside
`retrospectives`. Measured on 2026-12-06 on a copy of this build's record, 29,959
events: 156 ms for the first call after the start, then about 16 ms; the script's middle
of five gave 31 ms, beside 88 ms for the reading of `/retrospectives`. For comparison,
on the running portal the same day the reading answered in 21 ms and the Project page's
totals in 208 ms.

Tests:

- `test/record/work-since-last.test.ts`, the lead's:
  - The period: none before; one closed; one under way and none before; one under way
    with one before; the newest archived; the newest brought back.
  - Every event at one moment, so that only the log's order places it.
  - Work finished while one runs, by another session, is in.
  - A retrospective's work item is left out: an older one brought back and finished
    while a newer one is under way; a defect it caused stays in.
  - A defect finished with `unknown` is in the work items and not in the defects.
  - A defect edited to a task after its finish stays in the defects, with `kind` "task"
    among the work items.
  - Work items and a defect marked done by a handoff.
  - The order of each list, by the events.
  - Money with a sub-agent's run added; working time inside the claims; both absent
    when no run reached the work item.
  - The counts, with a withdrawn and a for-later finding left out.
  - Another project's work, which is not in.
  - An unknown project refused, with no event added.
  - The log read no more often for three work items finished than for one: `readsOf`,
    as in `test/record/retrospectives-reads.test.ts`.
  - Helpers the file lacks, copied from `test/record/totals.test.ts`: the record with
    sessions, `modelRequest` and the sub-agent's fields.
- The API and the tool's text, the developer's: the address's keys, `[]`, the 404 with
  and without a session, a sign of life with `?session=`, the 400 for `?session=abc`,
  and the reading of `/retrospectives` unchanged; a refused `start` with no second call;
  one `tool-call-measured` for `read`; all with no data on the first line; every line above word for word, "none",
  "since the project began", "no data", "under $0.01", "no fault", and a title with a
  full stop already, in the middle and at the end; the six actions, of which only
  `start` and `read` gain the sections.
- Older tests that compare the whole text of `start` or `read` gain the two sections:
  in `test/mcp/retrospective.test.ts` and `test/mcp/suggestions.test.ts`.
  `test/mcp/fault-kinds.test.ts` compares only the last lines, and stays as it is.
- `test/pages/money-text.test.ts` moves to `test/money-text.test.ts`, unchanged, and
  `test/pages/time-text.test.ts` imports `lengthBetween` from its new place.
- `test/templates/lead-skill-files.test.ts` keeps both copies of the skill the same. The
  reviewer of the code checks the skill's words and that one writer serves both.

### The Retrospective page (AP-154)

Settled on 2026-12-07. AP-154 gives each retrospective a page of its own, and the
address it reads. The human chose, on 2026-12-07: a finding moved later stays under the
kind this retrospective gave it, with a line that says so; what it read is the period
between the start of the one before and its own start; its history is one list in the
words of the feed; and older suggestions it judged have a section of their own.

**Which events are a retrospective's**

- **Its span** is the events after its `retrospective-started` and before the next
  retrospective's, or up to now for the newest. A takeover adds no
  `retrospective-started`, so the span of a retrospective taken over is one span.
- **Every `kind-created`, `findings-sorted`, `suggestion-made` and
  `suggestion-state-set` in its span is its own.** None of the four names its
  retrospective, except `suggestion-made`; the rule leans on `#getHeldBy` of
  `src/record/retrospectives.ts`, which refuses each of the four writes unless the
  newest retrospective is under way and held by the caller, and on a new one starting
  only when none is under way.
- **Its period,** for what it read, is the period of "When one is due" that ended at its
  start: the sign events after the start of the retrospective before it, by number, or
  from the project's start for retrospective 1, and before its own start. The periods
  of two retrospectives never overlap. A retrospective's own work item is in no period,
  as `signEventsAfter` of `src/record/retrospective-due.ts` leaves it out.

**The address**

`GET /projects/{project}/retrospectives/{retrospective}` answers one retrospective. A
number that is not a whole number from 1, or one the project does not have, is refused
with 404 and a line that names it, as `UnknownSuggestionError` does; a project that
does not exist is refused as on every address of a project. `since-last` keeps its own
route. Its answer holds:

- `retrospective`: the retrospective as the reading has it, `summary` included, and
  `underWay`, true only when it is the newest and its work item is started, as
  `findUnderWay` has it, so that the page reads no other answer.
- `read`: the defects that got a cause and the work items finished in its period, each
  with the fields `since-last` gives them, the figures of a work item as they are now;
  and `from`, the number of the retrospective its period starts at, absent for
  retrospective 1.
- `kinds`: each kind under which its last sorting in its span left at least one
  finding, and each kind it made,
  by name, as the Quality page orders them. A kind has its number, name, what belongs,
  `made` when it was made in its span, and its `findings`.
- A kind's `findings`: each finding whose last sorting within its span put it under
  that kind, in the order the record holds findings. Each has its work item's id and
  title now, its number, and the fields the Item page's findings have, as the finding
  stands now. A finding withdrawn since is left out, as the Quality page's counts leave
  it out. When a sorting after its span put it under another kind, `movedTo` holds
  that kind's number and name and the retrospective whose sorting holds now; it is
  absent when the kind now is this one.
- `suggestions`: the suggestions it made, as the reading has them, figures included.
  `stateSetBy` holds the retrospective that set the state now, when the state is not
  `made`.
- `judged`: each `suggestion-state-set` in its span that judged a suggestion another
  retrospective made, a move from `in-effect` or `helped` to `helped` or `withdrawn`,
  as `JUDGED_FROM` and `JUDGED_AS` of `src/record/suggestions-reading.ts` have it,
  oldest first: the suggestion's number, text
  and kind's name, the retrospective that made it, the state set and why. A suggestion
  of another retrospective put into effect, or withdrawn from `made`, in its span is
  in its history only.
- `history`: oldest first, the events of its work item's history, as the Item page has
  them, and the four kinds of event of its span, each as the feed's entry for it, with
  the session that did it. A `kind-created` has no entry in the feed, so this address
  gives it one of its own; the feed stays as it is.

**What it may cost:** the answer reads the project's events once, and the runs once for
the figures of what it read, as `since-last` does. The lead times it with
`tools/time-answers.sh` on a copy of the real record before the commit, on
retrospective 1, which sorted 1,021 findings.

**The page**

The page is at the address without `/api`: `/projects/{project}/retrospectives/{n}`,
headed "Retrospective n", with the time it was loaded, as every page. Its sections, in
this order:

- **The head:** its work item, linked; the session that started it; when it started;
  its status, as the Quality page writes it.
- **"What it read":** one line that says the period, "From the project's start to the
  start of this retrospective." or "From the start of retrospective m to the start of
  this one.", with m linked. Then the defects that got a cause, each with its cause,
  both linked; then the work items finished, each linked, with its kind, money, working
  time, faults caught and findings rejected. Money is marked as an estimate, and a work
  item with no usage reads "no data" for money and time. With none, "No defect got its
  cause in this period." and "No work item was finished in this period."
- **"Kinds of fault":** each kind as a line that opens to its findings: its name, what
  belongs, how many findings it sorted there, and "made here" when it was made in its
  span. A finding shows its work item, linked, its number, when, who found it, its
  text, and whose work it counts against, or "rejected". A finding with `movedTo` has
  the line "Moved to <name> by retrospective N.", with N linked. A kind it made and
  sorted nothing into does not open. With none, "It sorted no finding."
- **"Suggestions":** the suggestions it made, as the Quality page shows them, with
  "set by retrospective N", N linked, beside a state another retrospective set. With
  none, "It made no suggestion."
- **"Judged":** each entry of `judged`: the suggestion, the retrospective that made it,
  linked, the state set and why. Since AP-250 also the figure of that judgement:
  "The two pages show the figure as judged (AP-250)". With none, "It judged no suggestion of an earlier
  retrospective."
- **"Closing note":** its summary in full, shown as the Item page shows a closing note.
  With none: "Under way: no closing note yet." while it is under way, the newest with
  its work item started, as `findUnderWay` has it, and "No closing note." otherwise:
  an older one brought back after a newer one started is not under way.
- **"History":** each entry as a line of the feed, with its time. A kind made reads
  `made the kind of fault "<name>"`.

**The links to it**

- **The Quality page:** in the table of retrospectives, the number links to its page.
  The work item stays linked to the Item page.
- **The Item page:** a retrospective's work item has one line under its title,
  "Retrospective n of this project.", linked to the page. The item's answer gains
  `retrospective`, its number, only for such a work item. No other reader of the item's
  answer changes.

**Left out:** a finding's kind on the Item page, as "Left out" below has it; a page for
one kind of fault across all retrospectives; a link from the Quality page's table of
suggestions to the retrospective that made each one.

## How a human judges the retrospectives

Designed with AP-239 and agreed on 2026-12-09, for "Retrospective" in the
[scope](../scope/scope.md). The human agreed it on the two samples below. It is not
built. It changes what is shown of a
suggestion's figure, and adds one table to the Quality page. Nothing new is recorded. The
exact keys, words and tests are written here with the work items that build it, as for
the parts above.

### Why

- **A judged suggestion's figure keeps moving.** The figure is worked out from the record
  as it is now, so "after" takes in every later work item. Suggestion 3 of this build was
  judged "helped" at 0.2 faults for each work item, on 10 work items. On 2026-12-09 its
  figure read 1.0, on 76. The figure the judgement leaned on is kept only as words, in
  its why.
- **A withdrawn suggestion's figure counts work it has no hand in.** Its change was taken
  out of the instructions, and its "after" goes on counting.
- **No page says how the work went after a retrospective.** Its cost is on its work
  item's page, the work finished after it is on the next retrospective's page, and
  nothing sets one beside the other.

### The figure as judged

- **A judgement** is a `suggestion-state-set` that moves a suggestion from `in-effect` or
  `helped` to `helped` or `withdrawn`, as "The Retrospective page (AP-154)" has it for
  `judged`. `made` to `withdrawn` is not one.
- **The figure as judged** is the figure of "Suggestions, their states and their figure
  (AP-126)", worked out from the events that come before the judgement in the log's
  order, and from no other: the work items finished and claimed by then, and the
  findings as they were recorded, sorted, rejected and withdrawn by then.
- **Nothing is recorded for it.** So every judgement made before this is built has it
  too.
- **It never changes.** Nothing recorded is erased, so the events before a judgement stay
  as they are. A finding sorted, rejected or withdrawn later moves the figure now, and
  not this one.
- **A suggestion judged twice,** helped and later withdrawn, has one for each judgement.
  The suggestion's own is the newest's, as its `why` is.
- **Tried on 2026-12-09,** on a copy of this build's record, 56,535 events of AP, with
  `SuggestionsReading` and `FaultKindsReading` given only the events before each
  judgement. It has 21 judgements. The why of 19 of them names its figures, and each of
  the 19 came out the same: for suggestion 3, 1.9 for each work item before and 0.2
  after, on 10 work items.

**Which figure a suggestion has**

| State now | The figure now | The figure as judged |
| --- | --- | --- |
| made | none | none |
| in effect | yes | none: it is not judged yet |
| helped | yes: its change is still in the instructions | yes |
| withdrawn, after it was in effect | none | yes |
| withdrawn, from made | none | none |

- **A withdrawn suggestion loses the figure now.** This changes the block of AP-126,
  where a withdrawn suggestion that was in effect keeps its figure and goes on counting
  after, and the test that holds it.
- **A helped suggestion keeps the figure now.** A later retrospective may withdraw it
  "when the kind came back after all", and reads that from it.

**Where it is given and shown**

- **The reading:** each judged suggestion gains its figure as judged beside `figure`,
  with the same counts. `figure` is absent for a withdrawn one.
- **The answer of one retrospective:** each entry of `judged` gains the figure of that
  judgement.
- **The agents' text,** in the tool's section "Suggestions": the brackets of a judged
  suggestion hold the figure as judged and say so, and for a helped one the figure now
  after it, such as `(1.9 for each work item before, 0.2 after, on 10 work items, when
  judged; 1.0 after, on 76 work items, now)`.
- **The briefing** lists the suggestions in effect, which are not judged: it stays as it
  is.
- **The Quality page's table of suggestions:** for a judged suggestion, Before and After
  hold the figure as judged, with a muted line "when judged" under After. For a helped
  one a second muted line holds the figure now, "now 1.0 on 76 work items". For one in
  effect the two cells are as today.
- **The Retrospective page:** "Suggestions" as the Quality page has them, and each entry
  of "Judged" gains its figure, after its why.
- **The skill `/retrospective` stays as it is.** The why goes on saying why in words. A
  figure no longer has to be written into it to be kept.

**The sample** is
[samples/suggestion-figure-as-judged-look.html](samples/suggestion-figure-as-judged-look.html):
the table of suggestions of this build's Quality page on 2026-12-09, with the figures as
judged worked out as tried above. The human chose on it, on 2026-12-09, that a withdrawn
suggestion shows its figure as judged alone.

**What it may cost.** One read of the kinds for each judgement is too slow: tried as
above, it took 1.7 seconds for the 21 judgements, about 80 ms each. So the figures as
judged are worked out in the reading's one pass of the project's events, or each is
kept once it is worked out, as it never changes. An answer never reads the whole log
once for each judgement. The work item that builds it settles which of the two, and times the
reading with `tools/time-answers.sh` on a copy of the real record.

### The work after each retrospective

A table in the section "Retrospectives" of the Quality page, under a heading of its own,
"Work after each retrospective", after the table of retrospectives and before
"Suggestions". With no retrospective yet it is not there: the line "No retrospective
yet." stands for it too.

**The rows**

- **The first row is the work before retrospective 1.** Then comes one row for each
  retrospective, in the order of their numbers.
- **A retrospective's row holds the work items finished after it started and before the
  next one started,** by the log's order of their `item-finished`, as the signs of "Due,
  and how an agent is told (AP-124)" are counted. The newest one's row runs to now, and
  says "so far".
- **So the row of retrospective 3 holds what retrospective 4 read,** as "The
  Retrospective page (AP-154)" has a retrospective's period. A work item is finished
  once, so it is in one row.
- **The work item of a retrospective is in no row,** as it is in no period.
- **The figures are as they are now,** as on the Retrospective page. A finding recorded
  later, a cost reported later and a defect whose cause is named later all count in the
  row of their work item. So the defects caused of an old row can still grow.

**The columns**

| Column | What it holds |
| --- | --- |
| Work finished | "before retrospective 1", or "after retrospective 3", with the number linked to that retrospective's page. |
| Work items | How many work items the row holds. Every rate of the row stands beside this count. |
| Money for each (estimate) | The money of the row's work items that have usage, divided by how many those are. When some have none, a muted line says how many have, "on 93 with data". "no data" when none has. |
| Working time for each | The same, of their working time. |
| Faults caught for each | The faults caught on the row's work items, divided by the work items, with one figure after the point, as a suggestion's rate is written. |
| Faults the human found for each | The same, of the faults whose finder is the human. |
| Defects caused | The defects whose cause now is a work item of the row. A count, not a rate. |
| The retrospective's own cost (estimate) | The money of the retrospective's work item, and under it, muted, its working time. Empty in the first row. |
| Its suggestions | The suggestions it made, counted by their state now, "1 helped, 2 withdrawn". "none" when it made none. Empty in the first row. |

- **A work item's money, working time and faults caught** are those of "The defects with a
  cause and the work finished since the last one (AP-144)".
- **A row with no work item** reads 0 in Work items and "no work item" in the four rates.
- **The page judges nothing here either:** no colour, no mark and no order by a figure.
  The table has no row of sums: its rows are there to be set beside each other.

**An address of its own,** `GET /projects/{project}/retrospectives/periods`, as
`since-last` has one. The reading holds no usage, and the briefing, which reads it,
should not pay for usage. The Quality page makes one read more than today. The address
reads the project's events once and the runs once, as `since-last` does, whatever the
number of retrospectives. On 2026-12-09 `since-last` answered in 0.09 seconds on the
running portal. The work item that builds the address times it with
`tools/time-answers.sh`.

**What a human should know when reading it**

- **A row is few work items:** between 1 and 13 on this build, after retrospective 1.
  That is why each rate stands beside its count.
- **A count of faults can fall because a rule changed what counts as one.** Suggestion 5
  of this build had the reviewer of the rules report fewer things as faults. The faults
  the human found and the defects caused are the two columns that such a change does
  not move.
- **On this build the first row reads 0.0 faults found by the human.** Before
  retrospective 1, what the human corrected was not recorded as a finding. The record
  cannot tell that from nothing found.

**The sample** is
[samples/work-after-retrospectives-look.html](samples/work-after-retrospectives-look.html):
the section "Retrospectives" of this build's Quality page on 2026-12-09, with the table
drawn from the record's own figures.

### Left out of it

- **The figure written into the judgement's event.** The log gives it already, and for
  the judgements made before too.
- **A suggestion measured by defects, cost or time,** as "Left out" below has it. This
  build has about 30 defects with a cause, too few to tell one suggestion from another.
- **A verdict on a retrospective by the portal.** It shows the rows and judges nothing,
  as the vision's principle 7 asks.
- **A chart of the rows.**
- **The table in the tool's reading.** An agent that runs a retrospective reads the work
  since the last one, as today.

### What changes in the other docs when it is built

- **This doc:** the block of AP-126, where a withdrawn suggestion keeps its figure; the
  block of AP-142, for Before and After; the block of AP-128, whose section then has
  four tables and three headings of their own; the block of AP-154, for `judged`; and
  "Where it is shown".
- **[The pages](pages.md):** "3. Quality".
- **[The API](api-and-mcp.md):** the rows of the reading and of one retrospective, the
  new address, and the tool's text.
- **[The records](records.md), "What the answers keep":** the new answer among those
  that `tools/time-answers.sh` times.

### Its work items

Three, all built on 2026-12-09:

1. **A suggestion has its figure as judged,** in the reading, in the answer of one
   retrospective and in the agents' text, and a withdrawn one has no figure now: AP-248.
2. **The Quality page and the Retrospective page show it:** AP-250.
3. **The address `periods` and the table "Work after each retrospective":** AP-251.

### The figure as judged, in the answers and the agents' text (AP-248)

Settled on 2026-12-09. AP-248 gives each judged suggestion its figure as judged in the
record, in the answers of the reading and of one retrospective, and in the agents' text.
The two pages show it with the work item after it.

**In the record**

- **A judgement's figure** is the figure of AP-126 with every count taken from the
  events that come before the judgement's `suggestion-state-set` in the project's log:
  - **Before:** the same work items as the figure now, the last 10 finished before the
    suggestion took effect. Their findings under the kind are counted as they stood at
    the judgement.
  - **After:** the work items first claimed after it took effect and finished before
    the judgement.
  - **A finding counts as it stood at the judgement:** it was recorded before it, its
    kind is the one of the newest sorting before it, and it is rejected or withdrawn
    only when that happened before it.
  - **The work items of every retrospective are left out,** as in the figure now.
- **A suggestion in the reading gains `figureJudged`,** of the type of `figure`, when it
  has a judgement: the figure of its newest judgement.
- **`figure` is absent when its state now is `withdrawn`.** So a made suggestion has
  neither, one in effect has `figure` alone, a helped one has both, one withdrawn after
  it was in effect has `figureJudged` alone, and one withdrawn from made has neither.
- **A suggestion in effect was never judged,** as no move leads back to in effect. So the
  suggestions still watched, which the briefing lists, are as before.
- **Each entry of a retrospective's `judged` gains `figure`:** the figure of that
  judgement, which for a suggestion judged twice is not the newest's.
- **What it may cost:** a judgement's figure is worked out once and then kept with the
  project's readings, as "What the answers keep" in [the records](records.md) has it,
  for as long as the portal runs, by the judgement's place in the project's log. Every
  reader of it, the reading and the answer of one retrospective, reaches the same kept
  figures. The events before a judgement never change, so what is kept never has to be
  worked out again, and it is not written to the database. Working one out does not
  read the whole log once more for each judgement: tried that way on 2026-12-09 it took
  about 80 ms for each judgement on 56,535 events. The lead measures the reading on a
  copy of the real record before the commit: the first one after the start, and the
  ones after it, each beside today's.
- **Measured on 2026-12-09,** on a copy of this build's record, 58,367 events of AP and
  21 judgements, on a machine that other sessions loaded. With
  `tools/time-answers.sh`, the middle of five: `retrospectives` 0.279 seconds and
  `briefing` 0.114, beside 0.337 and 0.104 on the running portal with the code before,
  so the readings after the first cost nothing more. The first reading after a start,
  measured by the developer inside one process: about 76 ms, beside 38 ms before. A
  figure is worked out from the events of the ten kinds a figure is read from, kept
  apart as the log is taken in, and not from the whole log.

**In the answers**

- **Every answer that holds `suggestions`, or one `suggestion`,** has them as the reading does: `GET` and
  `POST /projects/{project}/retrospectives`, the answers of `suggest` and of `state`,
  and `GET /projects/{project}/retrospectives/{retrospective}`. `figureJudged` has
  `before`, `{ workItems, findings }`, and `after`, `{ workItems, findings, unsorted }`.
- **The briefing's `suggestionsWatched`** does not change.
- **`judged` of one retrospective:** each entry gains `figure`, with the same keys.
- **The pages' types of these answers** gain the keys, and the pages show what they
  showed. Until the next work item is pushed, the Quality page's cells Before and After
  are empty for a withdrawn suggestion, as its `figure` is gone.

**The agents' text,** in the section "Suggestions" of the tool, after the line of
`suggest` and of `state` too:

- **The figure's words** are those of AP-126: `2.1 for each work item before` or
  `no work item before`; then `, 0.8 after, on 5 work items` or `, none after yet`;
  then `, 2 findings not sorted yet` when there are some.
- **In effect:** the brackets hold the figure now in those words, as before.
- **Withdrawn after it was in effect:** the figure as judged in those words, then
  `, when judged`: `(0.2 for each work item before, 0.5 after, on 12 work items, when
  judged)`.
- **Helped:** the same, then `; `, the after part of the figure now without its comma
  before, and `, now`: `(1.9 for each work item before, 0.2 after, on 10 work items,
  when judged; 0.9 after, on 77 work items, 35 findings not sorted yet, now)`. With no
  work item after now, which only a judgement with none after gives: `; none after yet,
  now`.
- **Made, and withdrawn from made:** no brackets, as before.
- **The briefing's list** of suggestions still watched is as before.

**The readers of `figure`,** each named: the tool's text in `src/mcp/suggestion-text.ts`,
changed here; the briefing's text, which has suggestions in effect alone; the Quality
page's table of suggestions and the Retrospective page, changed with the next work item.

### The two pages show the figure as judged (AP-250)

Settled on 2026-12-09. AP-250 has the Quality page's table of suggestions and the
Retrospective page show the figure as judged that the answers hold since AP-248. The
human agreed the look on the sample
[samples/suggestion-figure-as-judged-look.html](samples/suggestion-figure-as-judged-look.html).
This block says what the sample cannot show. No answer changes.

**The table of suggestions,** on the Quality page and in "Suggestions" of the
Retrospective page, which is drawn by the same code. Only the cells Before and After
change, and they go by which figures the suggestion has in the answer:

| The answer has | Before | After |
| --- | --- | --- |
| `figure` alone: in effect | The figure now, as before AP-250. | The figure now, as before AP-250. |
| `figureJudged` alone: withdrawn after it was in effect | The figure as judged. | The figure as judged, then the line "when judged". |
| Both: helped | The figure as judged. | The figure as judged, then "when judged", then the figure now on a line that starts with "now ". |
| Neither: made, or withdrawn from made | Empty, as before. | Empty, as before. |

- **A figure's words are those of "The Quality page and the feed, second part
  (AP-142)":** in Before the rate on its work items, "1.9 on 10 work items", or "no work
  item"; in After the same, or with no work item "none yet" for the figure now.
- **A figure as judged with no work item after reads "none",** without "yet": it stays
  as it is.
- **The lines of After, in this order,** each after the first muted and on a line of its
  own: the rate of the figure as judged; "2 findings not sorted yet" when the figure as
  judged has some, in AP-142's words; "when judged"; for a helped suggestion "now " and
  the After of the figure now, such as "now 0.9 on 77 work items" or "now none yet";
  then the figure now's own "35 findings not sorted yet" when it has some.
- **The value a click on a head orders the cells by** is the rate of the figure the cell
  shows first: the figure as judged when the suggestion has one.
- **Before of a helped suggestion holds the figure as judged alone.** The figure now's
  Before differs from it only when a finding of those work items was sorted again or
  withdrawn since, and the sample the human agreed has one Before.

**"Judged" of the Retrospective page:** each entry gains, after its why, one more muted
line with the figure of that judgement, from the entry's `figure`: "When judged: 1.9 on
10 work items before, 0.2 on 10 work items after." With no work item before, "no work
item before"; with none after, "none after". With findings not sorted, ", 2 findings not
sorted yet" stands before the full stop, or ", 1 finding not sorted yet". An entry
with no why has the line all the same, in the place the why would have before it. An entry of a suggestion judged twice shows the
figure of its own judgement, as its `figure` is.

**What does not change:** the briefing and the agents' text, the other tables of the
section, and every answer. A count has its thousands separated, as on every page.

### The work after each retrospective: the address and the table (AP-251)

Settled on 2026-12-09. AP-251 builds "The work after each retrospective" above: an
address that answers the rows, and the table on the Quality page. The human agreed the
look on the sample
[samples/work-after-retrospectives-look.html](samples/work-after-retrospectives-look.html).
No event is added.

**The address,** `GET /projects/{project}/retrospectives/periods`, answers `periods`, a
list in the order of the rows, with status 200.

- **With no retrospective in the project, `periods` is `[]`.** Otherwise its first
  entry is the work before retrospective 1, and one entry follows for each
  retrospective, in the order of their numbers, whatever the status of its work item
  now: under way, done or archived. An archived one is still a mark, as for the due.
- **An entry's work items** are those with an `item-finished` after the start of its
  retrospective and before the start of the next one, by the log's order; for the first
  entry, before the start of retrospective 1; for the last, up to now. The work item of
  any retrospective is left out, as `signEventsAfter` leaves it out. They are the work
  items `workInPeriod` of `src/record/work-since-last.ts` gives for that stretch.
- **An entry holds counts and sums, never a rate:** the page divides.

  | Key | What it holds |
  | --- | --- |
  | `workItems` | How many work items the entry has. |
  | `withUsage` | How many of them have usage, as `since-last` gives a work item its `costUsd`. |
  | `costUsd` | The sum of the money of those. 0 when none has usage. |
  | `workingMs` | The sum of their working time. 0 when none has usage. |
  | `faultsCaught` | The sum of the faults caught on the entry's work items, as `since-last` counts them. |
  | `faultsByHuman` | How many of those faults have `human` as their `foundBy`, word for word. |
  | `defectsCaused` | How many work items of the project have, as their cause now, a work item of the entry. Each is counted once. |
  | `retrospective` | Absent in the first entry. Otherwise the keys below. |

- **`retrospective` holds** `number`; `item`, its work item's id; `costUsd` and
  `workingMs`, the money and the working time of its work item as they are now, both
  absent when it has no usage; and `suggestions`, the suggestions it made counted by
  their state now, with the four keys `made`, `inEffect`, `helped` and `withdrawn`, each
  0 when it has none.
- **A fault** is a finding that is neither rejected, nor for later, nor withdrawn, as
  `faultsCaught` counts it. A finding for later that was rejected afterwards is
  rejected, and no fault.
- **It is a read like every other,** as `since-last` is: it may name its session as
  `?session=`, with the refusals and the order of every read, and an unknown project is
  refused with 404. Its route stands before the route of one retrospective, as
  `since-last`'s does, so that "periods" is not taken for a number.
- **What it may cost:** it reads the project's events once and the runs once, as
  `since-last` does, whatever the number of retrospectives: the figures of the work
  items are worked out once for all entries, not once for each entry.
  `tools/time-answers.sh` gains the answer `periods`, after `since-last`, in
  `tools/time-answers.ts`, and the lead measures it and the Quality page's answer on a
  copy of the real record before the commit.
- **Measured on 2026-12-09,** on a copy of this build's record, 58,367 events of AP and
  14 retrospectives, on a machine that other sessions loaded: `periods` 0.051 s, beside
  `since-last` 0.008 s, `retrospectives` 0.070 s and `totals` 0.207 s, the middle of
  five each. So the Quality page asks for about 0.05 s more. Most of it is the working
  time of about 200 work items, which rebuilds a session's stretches for each work item
  the session held; keeping them for each session would cut it, and is not done.
- **In the record,** a class of its own beside `WorkSinceLast`, `RetrospectivePeriods`,
  which `PortalRecord` gains as `retrospectivePeriods`: `getOf(project)` answers the
  list. It counts the suggestions from the events, and does not work out their
  figures. Nothing is kept between answers.

**The table,** on the Quality page, in the section "Retrospectives":

- **The page reads the address once,** with no `session`, after the reading. Any answer
  but 200 is a fault of the portal, as for every read of a page. A `days` that is
  refused and a project that does not exist are answered as before, and the address is
  not asked. The reading and the address are two reads: a retrospective started between
  them is in one and not yet in the other, and the table follows the address.
- **Its place:** after the table of retrospectives, or the line in its place, and
  before the heading "Suggestions". With `periods` empty, nothing of it is there: no
  heading, no line and no table.
- **Its heading** is "Work after each retrospective", one level below "Retrospectives",
  as "Suggestions" is. Under it one muted line: "Each row holds the work items finished
  after that retrospective started and before the next one did, with their figures as
  they are now."
- **One row for each entry of `periods`,** in its order. The heads, in this order: Work
  finished, Work items, Money for each (estimate), Working time for each, Faults caught
  for each, Faults the human found for each, Defects caused, The retrospective's own
  cost (estimate), Its suggestions. A head may wrap, and the cell of Work finished does
  not.

  | Column | What it holds |
  | --- | --- |
  | Work finished | "before retrospective 1" for the first entry, as text. Otherwise "after retrospective 3", the number linked to that retrospective's page. In the last row, when it is not the first, a muted line under it: "so far". |
  | Work items | `workItems`, a figure. |
  | Money for each (estimate) | `costUsd` divided by `withUsage`, as the pages write money. When `withUsage` is below `workItems` and above 0, a muted line under it: "on 93 with data". "no data" when `withUsage` is 0 and the row has work items. |
  | Working time for each | `workingMs` divided by `withUsage`, as the pages write a length, with the same muted line and the same "no data". |
  | Faults caught for each | `faultsCaught` divided by `workItems`, as a suggestion's rate is written, "8.6". |
  | Faults the human found for each | `faultsByHuman` divided by `workItems`, the same. |
  | Defects caused | `defectsCaused`, a figure. |
  | The retrospective's own cost (estimate) | The money of `retrospective.costUsd`, and under it, muted, its working time and " working": "6 min working". "no data" when it has no usage. Empty in the first row. |
  | Its suggestions | The counts of `retrospective.suggestions` that are above 0, in the order made, in effect, helped, withdrawn, joined with ", ": "1 in effect, 2 withdrawn". "none" when all four are 0. Empty in the first row. |

- **A row with no work item** reads "0" in Work items, "no work item" in the four cells
  "for each", and "0" in Defects caused.
- **Counts have their thousands separated,** as every count of the page. A
  retrospective's number has none, as in the table of retrospectives.
- **The value a click on a head orders by** is the number the cell shows, not rounded;
  in Work finished the retrospective's number, and 0 for the first row; in Its
  suggestions how many suggestions it made. A cell that reads "no data", "no work item"
  or nothing has no value.
- **The page judges nothing:** no colour, no mark, and no row of sums.

**What changes with it:** [the API](api-and-mcp.md) gains the address's row;
[the pages](pages.md), "3. Quality", names the table; [the records](records.md), where
it names the command that times the answers, names `periods` among them; the block of
AP-128 above says the section has four tables and three headings of their own; "Where
it is shown" above gains the table's row.

## Left out

- **Changing or joining kinds.** A kind that is wrong is left empty: its findings are
  sorted again.
- **A finding's kind on the Item page.**
- **Defects sorted into kinds,** and suggestions measured by defects, cost or time.
- **A line on the Project page or on Telegram** that says one is due.
- **The portal judging a suggestion by itself.**
- **What the scope has under "Later":** lessons about one piece of code, tuning what
  makes one due, and a retrospective over several projects.

## The questions, answered

The human answered these on 2026-12-06.

| Question | Answer |
| --- | --- |
| When does it run? | When the portal's figures call for it, checked each time a work item is finished. Not after every work item. |
| Who puts a suggestion into effect? | The agent, for the agents' own rules and instructions, in a commit the human can read and undo. The choice of model and effort stays with the human. |
| What is it called? | Retrospective, the trade's word, with the skill `/retrospective`. The human's first word for it was "dreamer". |
| What makes one due? | A short fixed list of simple signs. No trends. |
| Where does the human see it? | In a new section of the Quality page. |
| What does the briefing hand an agent? | That one is due, and the suggestions still watched, one line each. |
| How do its cost and time reach the record? | It is a work item of its own. |
| Who starts it when it is due? | The session that is told, by itself, between two work items. |
| What is a suggestion measured by? | A kind of fault only. |
| How many finished work items make one due? | 10. |
| Which signs are on the list? | Two: the finished work items, and a defect that got its cause. |
| How does the skill call the portal? | Through one new MCP tool, `retrospective`. |
| Where do the work items go? | In a new slice, and in epic 3, Quality. |
| What happens to this build's count by hand? | The retrospective replaces it once it is built. |
