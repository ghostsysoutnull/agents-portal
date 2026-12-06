# Design: the retrospective

Status: agreed on 2026-12-06. The questions the human answered are at the end.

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
only when it has something to say:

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
  skill reads the due from the briefing and from `finish`.
- **The Quality page reads the same address.**

**Five kinds of event:**

| Kind | Added when | Details |
| --- | --- | --- |
| `retrospective-started` | a retrospective is started | retrospective, item |
| `kind-created` | a kind of fault is made | kind, name, belongs |
| `findings-sorted` | findings are sorted into kinds | the findings: for each its work item, its number and its kind |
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
| Quality page, a new section "Retrospectives", after "Faults by work item" | A line when one is due, and why. Each retrospective: its number, its session, when, and the first line of its summary, with a link to its work item. A table of suggestions, by number: what to change, its kind, its state, the commit, and its figure. A table of kinds of fault, by name: what belongs under it, the faults caught and the findings rejected. One line with how many findings are under no kind. |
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
7. **A check:** the first retrospective is run on this build's own record.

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
- **It is answered** with 200 and three keys: `retrospective`, the one the session holds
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
  it over is in `heldBy`, never in `session`.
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
  AP-124 the briefing's two addresses, the answer of `finish` and the reading do.

**The tool `retrospective`**

- **It takes** `session`, needed, and `action`, text, needed. Fields of later actions are
  added with them.
- **`start` calls the start's address, and `read` the reading's,** with the session.
- **An action that is not known** is answered by the tool itself, before any call of the
  API, so it adds no sign of life. As for every call of a tool, its sizes are still
  measured: one `tool-call-measured` is added, and nothing else. Its line, for the action
  `stop`, is: `No action "stop": the actions are start and read.` A missing `action`, or
  one that is not text, is refused by the tool's input schema, as for every tool.
- **What `start` answers** is one line, then on the next line, with no blank line
  between, the reading's text. The first line is one of:
  - new: `Retrospective 2 started, as work item AP-131.`
  - taken over: `Retrospective 2 taken over, as work item AP-131.`
  - already held: `This session holds retrospective 2 already, as work item AP-131.`
- **The reading's text,** for `read` and after the start's line, is a section with a line
  for each retrospective. A whole answer of `start`, word for word:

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
  `action`'s is "start or read".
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
  each counts once.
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
briefing has no `retrospective`, not even "Retrospective: none":

- Due: `Retrospective: due. 12 work items were finished and 1 defect got its cause since retrospective 3.`
- Under way and held: `Retrospective: retrospective 4 is under way, held by session 30.`
- Under way and not held: `Retrospective: retrospective 4 is under way and not held. Run /retrospective to go on with it.`

**Switched off until AP-127.** The human chose it on 2026-12-06: without the skill, the
two lines would tell every session to run `/retrospective`, which does not exist yet,
and on this build one is due at once.

- **`AppAssembly` in `src/main.ts` gains `retrospectiveLines`,** optional, `true` or
  absent. The portal's own assembly in `main.ts` leaves it out until AP-127.
- **Absent, the text of `finish` and of the briefing have no retrospective line,** as
  before AP-124. Present, they have the lines above.
- **The REST answers are the same either way:** `retrospectiveDue`, the briefing's
  `retrospective` and the reading's `due` are always there when they apply.
- **The MCP tests of the lines pass it.** One test pins that with it absent neither line
  is written, for a finish and a briefing where one is due.
- **AP-127 removes the option,** and the lines are always written.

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
  portal leaves `retrospectiveLines` out, so it stays as it is until AP-127 removes the
  option; then it gains the second line.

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
