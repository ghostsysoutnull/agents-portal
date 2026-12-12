# Design: the records

Status: agreed on 2026-12-04.

Part 1 of the design. It says what the portal keeps and how the pieces relate, for the
first version set in the [scope](../scope/scope.md). It does not say how anything is
stored or built, but for "How the log is read" below, added with AP-33, and "What the
answers keep", added with AP-120.

## The event log

The record is a log of events. Every action in the portal adds one event for each fact it
records, and an event is never changed or removed.

**Once, by hand:** on 2026-12-06, with AP-83 and at the human's word, four events were
taken out of this build's own record. They were two commits of a test, and the two moves
of a branch that came with them, which a test had sent to the real portal. The numbers
7816 to 7819 are missing from that log since. The portal itself still refuses every
change and every removal.

Each event says:

- when it happened;
- which project it belongs to;
- who did it: a session, or a caller of the API;
- what kind of event it is;
- the details for that kind.

A mistake is corrected by a new event, not by editing an old one. Archiving is an event
too.

The current state is worked out from the log: the status of each work item, who holds
which claim, every total of cost and time, and which sessions died.

### How the log is read

Added on 2026-12-06, with AP-33. Until then every read took the project's whole log from
the file and turned each row into an event again. One answer of the Activity page made
about 60 such reads, and took 2.6 seconds on this build's record of 19,132 events.

The log is the class `EventLog`. It has two reads: `getEvents(project)`, a project's
events, and `getAllEvents()`, the events of every project. Both answer what they answered
before, in the same order: oldest first, by the event's number. What changes is how.

- **The log keeps every event it has read, in memory.** A row of the file is turned into
  an event once.
- **Each read first asks the file for the events it has not kept yet:** those of every
  project with a number above the highest number it has kept. It adds them to what it
  keeps, then answers from memory. The first read after a start takes them all.
- **An event that another log added to the same file is found the same way.** The log
  does not need to have added an event itself to answer it.
- **A read with nothing new answers the same list as the read before it,** the same
  object and not a copy. That holds for each project by itself, and for the events of
  every project.
- **A read with something new answers a new list** for each project that got an event,
  and for the events of every project. The lists answered before stay as they were, and
  the list of a project that got no event stays the same object.
- **Either read takes the new events in for both.** When `getAllEvents()` found a new
  event of a project, the next `getEvents` of that project answers a new list that ends
  with it, and the other way round.
- **An event is the same object in every list that holds it,** and from one read to the
  next.
- **Nothing that a read answers can be changed.** The list, each event, who did it and
  its details, with every list and object inside the details, are frozen with
  `Object.freeze`. A try to change one of them throws a `TypeError`. The time of an event
  is a `Temporal.Instant`, which cannot be changed as it is, and is not frozen.
- **A project with no events has an empty list,** frozen as well. It is one empty list
  for every such project, and the log keeps nothing under a project's name before it has
  read an event of that project: a name that is only asked for costs no memory. No test
  can see what the log keeps, so the reviewer of the code checks this one.
- **Events that are refused together leave what is kept as it was:** the next read
  answers the same list as the one before the refusal.
- **What is kept is kept until the portal stops.** The file refuses every change and
  every removal, so nothing kept goes stale. An event taken out of the file by hand, as
  on 2026-12-06 above, stays in the answers until the portal is restarted. An event put
  into the file by hand under a number that is free and not above the highest number
  kept, such as 7816, is not read before the portal is restarted.
- **Nothing that reads the log changes.** Since AP-120 the classes that read the claims,
  the runs and the work items read them through what is kept, and some tests build them
  differently: "What the answers keep" below. As AP-33 left it: `getEvents` and `getAllEvents` are called in
  34 places under `src/`. None of them sorts a list it was answered, adds to it or
  writes into an event: each works on a list of its own. No older test breaks.

**What it costs,** measured on 2026-12-06 on a copy of this build's record of 19,132
events: the events kept take about 9 MB of memory, and the first read 51 ms. On a record
of 104,392 events, made from the same copy by repeating its reports, they take about
46 MB and 289 ms.

**What it gives,** measured on the same day, on a second portal that nothing else asked.
Each figure is the middle one of five answers, before and after everything this section
says, on the copy of 19,132 events. The last column is the answer after, on the record
of 104,392 events.

| Answer | Before | After | After, on 104,392 events |
| --- | --- | --- | --- |
| The Activity page's, `activity` | 2.57 s | 0.20 s | 1.4 s |
| The Project page's, the project | 1.92 s | 0.08 s | 0.6 s |
| A work item's | 1.58 s | 0.17 s | 1.3 s |
| The Quality page's, `totals` | 1.30 s | 0.29 s | 2.2 s |
| A session's | 1.08 s | 0.12 s | 0.8 s |
| The briefing | 0.69 s | 0.02 s | 0.17 s |
| One slice | 0.34 s | 0.006 s | not measured |

- **No answer changed.** 195 answers were saved before and after, worked out at one
  fixed moment on the copy: every work item, session, slice and epic, the project, the
  activity, the totals, the briefing, searches and six pages. Each was the same, byte
  for byte.
- **An answer still goes through every event of the project,** in memory, each time it
  is worked out, and most answers do so several times. So the time still grows with the
  record: the last column. AP-120, answers stay fast on a record of 100,000 entries,
  has that: "What the answers keep" below.

**Two times are compared by their nanoseconds.** This changes no answer: it is the same
comparison, made in less time.

- **`compareTimes` is new,** beside `isBefore` in `src/record/is-before.ts`. It takes
  two times and answers -1, 0 or 1, as `Temporal.Instant.compare` does, from their
  `epochNanoseconds`. `isBefore` compares the same way.
- **Every `Temporal.Instant.compare` under `src/` becomes `compareTimes`,** with the
  same two times in the same order and nothing else changed on its line. There are 21,
  in 16 files. After that the two are the one place that compares two times.
- **The rule of silence,** `isSilentTooLong` in `src/record/silence.ts`, turns its limit
  into nanoseconds once, when it is made, with `limit.total("nanoseconds")`. A session
  is silent too long when the nanoseconds from its last sign of life to the time asked
  about are the limit's or more. `foundDeadAt` stays as it is.
- **No new test fails without it.** The tests in `test/record/times-compared.test.ts`
  pin what holds before and after, to the nanosecond, and the older tests guard every
  place that compares. On this machine one `Temporal.Instant.compare` took 0.40
  microseconds and one comparison of nanoseconds 0.03.

**One more place works less, and answers what it answered:** in
`src/record/run-reading.ts`, where the runs of the sessions are worked out, the claim a
session held at a moment is looked for among that session's claims, not among the claims
of every session.

**Left out:** the stretch of time a report covers is still worked out anew, from text,
each time the runs are. Kept once for each report, it took the Activity page's answer
from 0.19 seconds to 0.11 on the copy of the record. It needs a place that keeps it,
and the code has no state outside its objects. AP-120, answers stay fast on a record of
100,000 entries, keeps it: "What the answers keep" below.

**The tests the kept log has,** in `test/record/event-log-kept.test.ts`:

- two reads with nothing added between them answer the same list: for a project, for
  every project, and for a project with no events;
- after an event is added, a read answers a new list that ends with it, for a project
  and for every project, and the lists answered before still have their old length;
- the events that were in a list before are the same objects in the new one;
- an event in a project's list is the same object in the list of every project;
- an event added to another project leaves a project's list the same object, and gives
  the events of every project a new list;
- an event first read by `getAllEvents()` is in the project's next list, which is a new
  one, and an event first read by `getEvents` is in the next list of every project;
- an event that a second log adds to the same file, after the first log has read, is in
  the first log's next read of the project, once, and in its read of every project;
- an event that a second log adds to another project leaves the first log's list of a
  project the same object;
- a list cannot be added to: a project's, every project's, that of a project with no
  events, and every project's in a log with no events;
- an event cannot be given another kind, who did it cannot be changed, its details
  cannot be changed, a list inside its details cannot be added to, an object inside its
  details cannot be changed, and neither can an object in a list inside its details:
  each throws a `TypeError`;
- after events refused together, a read answers the same list as before the refusal,
  for a project and for every project, and an event added after the refusal is read
  once, after the events kept before;
- an event taken out of the file by hand stays in the next read, and an event put in by
  hand under a free lower number is not in it.

**The tests on comparing times,** in `test/record/times-compared.test.ts`: `isBefore`
and `compareTimes` for a time one nanosecond earlier, the same time and one nanosecond
later; `compareTimes` against `Temporal.Instant.compare` for times centuries apart;
three times sorted oldest first; and the rule of silence at its limit less one
nanosecond, at its limit, one nanosecond over it, with a limit of its own, and for a
sign of life after the time asked about.

### What the answers keep

Added on 2026-12-06, with AP-120, answers stay fast on a record of 100,000 entries. Since
AP-33 the log is in memory, but each answer still works out the claims, the runs and
the work items from every event of the project, and most answers do so several times.

**Where the time went,** measured on 2026-12-06 with `tools/time-answers.sh`, on a copy
of this build's record of 20,272 entries grown to 100,000 by repeating its reports. Each
figure is the middle one of five answers.

| Answer | 20,272 entries | 100,000 entries |
| --- | --- | --- |
| The Activity page's, `activity` | 0.11 s | 0.84 s |
| The Project page's, the project | 0.13 s | 0.90 s |
| A work item's, AP-33 | 0.27 s | 2.18 s |
| The Quality page's, `totals` | 0.44 s | 3.36 s |
| A session's, the one with the most reports | 0.19 s | 1.30 s |
| The briefing | 0.04 s | 0.17 s |
| One slice | 0.01 s | 0.06 s |

On 100,000 entries, for one answer: the work items were worked out from every event 14
times for the Activity page, 8 for a work item and 113 for the Quality page, 111 of them
to find the cause of each defect. The runs were worked out 3 or 4 times for a work item
and for a session. Each time, the stretch of time of every report was read again from
its text: 95,010 reports, up to 380,040 times for one answer.

**The rules**

- **The portal keeps what it works out of a project's events,** in one object,
  `ProjectReadings`, made once in `assembleRecord` and handed to the classes that read
  the claims, the runs or the work items. Nothing is kept outside an object, and no
  object is shared through a static field. A read brings what is kept up to date and
  then answers, as the log does since AP-33: that is accepted.
- **It keeps nothing under a project's name before an answer has asked for it.** A name
  that is only asked for and has no events costs no memory. No test can see what is
  kept, so the reviewer of the code checks this one.
- **What is kept is brought up to date from the log's list of the project's events.**
  The same list as the time before: nothing is worked out. A new list that holds the
  last event taken in at the same place: only the events after it are taken in. Any
  other list: everything is worked out anew from it. The log only adds at the end, so
  no list from the log reaches the last case: it is a guard, no test can make it, and
  the reviewer of the code checks it.
- **These are kept, and each takes in only the new events:**
  - The stretch of time each report was under way, read from its text once for each
    report. Before, it was read again in each working out of the runs.
  - The claims, as the events make them, before any cut at a time. A claim still held
    and a session silent too long are settled at the time asked, on a copy. What is kept
    never depends on the time an answer was worked out for.
  - The runs, with the claims they were given after the cut. The claims are the same
    when they have the same count, and each has the same session, work item, start and
    end, compared as text; a claim still held has no end. While they are the same, the
    new events are taken into the runs kept. When they differ, because a claim began or
    ended, or a cut at a time ended one, the runs are worked out anew, once, and kept
    with those claims.
  - The work items, with the cause of each defect, and the project as the events tell
    it.
- **Within one answer of the Quality page,** these are worked out once for the answer
  and not once for each work item: each session's stretches of work, the claims of each
  session on each work item, when each work item was made and finished, and the cause of
  each defect, taken from the work items the answer has read already. A period's
  figures still come from the period's events, as today.
- **The Activity page's feed is not kept.** Its entries are worked out for each answer,
  as today, from the claims, runs and work items that are kept. A commit's line takes its
  session, its titles and its places at the time asked, and the count of commits that
  arrived pushed together from the whole list, as today. Should its answer stay above
  0.3 seconds on 100,000 entries, the lead files a work item that keeps the feed.
- **Nothing an answer was given changes afterwards.** A list of work items, of claims or
  of runs, and a run's usage, handed out, is not added to when a later event is taken
  in. Each is frozen, or a copy.
- **The ways of working out from a list of events stay,** with what they answer today:
  the claims up to a time, the work up to a time, the work items of a list, the cause
  of a defect. They are used for lists that are not the log's, such as a period's
  events and a search, and they are what the tests compare the kept readings with.
- **No answer changes.** An answer worked out from what is kept is, byte for byte, the
  one a portal that starts on the same record works out at the same moment.
- **What it may cost:** on 100,000 entries, each answer in the table above takes 0.3
  seconds or less, as the middle of five. That holds when nothing was recorded between
  two answers, and when one report was recorded before each. The memory the portal
  takes after the first answer is measured too, and may grow by at most half of what
  the log takes. `tools/time-answers.sh` measures them. No test can see a time, so the
  developer and the lead measure it before the commit, and the lead writes the figures
  here.

**What it gives,** measured on 2026-12-06 with `tools/time-answers.sh`, on the same copy
grown to 100,000 entries, as the middle of five. The last column has one report
recorded before each answer.

| Answer | Before | After | After, a report before each |
| --- | --- | --- | --- |
| The Activity page's, `activity` | 0.84 s | 0.13 s | 0.16 s |
| The Project page's, the project | 0.90 s | 0.16 s | 0.19 s |
| A work item's, AP-33 | 2.26 s | 0.17 s | 0.20 s |
| The Quality page's, `totals` | 3.50 s | 0.56 s | 0.64 s |
| A session's | 1.61 s | 0.06 s | 0.08 s |
| The briefing | 0.18 s | 0.03 s | 0.04 s |
| One slice | 0.07 s | 0.03 s | 0.04 s |

- **The Quality page's answer misses 0.3 seconds.** Of its 0.56 seconds, sorting each
  session's stretches of work takes about 0.2, the figures of each week about 0.18, and
  the choice of model and effort with the findings' models about 0.16. AP-132, the
  Quality page answers in 0.3 seconds on a record of 100,000 entries, has it.
- **Memory:** what the answers keep takes 21.2 MB after a collection of garbage, against
  43.5 MB for the log, and 22.2 MB after 35 more reports.
- **No answer changed.** The 7 answers of the table were saved before and after, at one
  fixed moment, on the copy of 20,272 entries and on that of 100,000. Each was the same,
  byte for byte.

**Every reader, in or out.** These read through `ProjectReadings`: what reads
`readWork` today, which is the runs, the rework, the times, the models of a finding, the
tool calls and the recent sessions; the Quality page's figures, which read
`readWorkUpTo` up to the end of the period; the claims, the sessions and the signs of
life, which read `readClaims`; the commits, which read the claims and the work items;
the work items, the search and the projects, which read the work items or the project.
The Activity feed reads the kept claims, runs and work items, and works its entries out
anew. Since AP-248 the figures as judged of a project's suggestions are kept with the
project's readings too, each by the place of its judgement in the project's log, and
the suggestions and the answer of one retrospective read them there:
[the retrospective](retrospective.md), "The figure as judged, in the answers and the
agents' text (AP-248)". The handoffs, the notes, the findings, the slices and the epics read the events as
today.

**The command that times the answers:** `bash tools/time-answers.sh <record> <size>`.
Since AP-128 it times `retrospectives` too, the reading the Quality page asks for; its
figures are in [the retrospective](retrospective.md), "The Quality page and the feed,
first part (AP-128)", and the table above stays as it was measured. It times
`since-last` too, and since AP-251 `periods`, the rows of the Quality page's table of
the work after each retrospective.
Its first line says how it is used. It copies the record, grows the copy to about
`<size>` entries by repeating its reports, starts a second portal on it on a free port,
with the clock stood still one hour after the copy's last entry, and prints the time of
the first answer after the start, then the middle time of five for each answer of the
table, and the memory the portal takes. With `--save <folder>` it saves each answer, so
that two runs can be compared byte for byte. With `--new-report` it records one report
into the copy before each answer, with a time one second after the one before. It stops
the portal and removes the copy when it ends, on an error and on Ctrl-C too.
`--new-report` and the memory are added with AP-120.

**The tests,** in `test/record/kept-answers.test.ts`, written by the lead: a portal that
keeps answers each address that reads a project's record, as text, exactly as a portal
that starts on the same record. For both projects: the project, its activity, briefing,
commits, events, handoffs, work items, sessions, slices, epics and repository, its
totals for every day, 7 days and 30 days, and a search. For the project AP each work
item and each session, its slice 1 and its epic 1; for the project XY its work item and
its session. The record grows one step at a time:

- a slice and an epic with a work item in them, and a session in the other project that
  claims and reports;
- claims, reports, a sub-agent that ends and one that runs on;
- a report that comes after its claim ended;
- findings, a finish, and a defect with its cause, then turned into a task;
- a commit made while a claim is held, and one after;
- a session silent past the limit, the work item of its lapsed claim archived, and the
  session coming back;
- an archive and a restore, and a handoff;
- eight days on, a session that does a work item, so that 7 days cut the record.

After some steps the answers are compared at the step's time, 45 minutes later, and at
the step's time again. A second test has another portal on the same file record a
report and a finish.

**The tests the developer adds,** on the kept readings themselves, each against the way
of working out from the whole list:

- the claims cut at a time past the limit of silence, then at an earlier time, then
  after one more event;
- the work items, claims and runs handed out before an event, unchanged after it;
- the runs after a report made during a claim and recorded after the claim ended;
- the runs kept, not worked out anew, when the claims after the cut are the same;
- the work items after each event of one record that has a work item made, edited in
  each value, its cause recorded, each status, placed in a slice and an epic and taken
  out, archived and restored.

**What else changes:** a constructor that a test calls directly is changed only where
it must be. The tests that call `new WorkItems`, `new Claims` or `new Sessions` are in
`test/record/`: `work-items`, `claims`, `claims-finish`, `findings`, `notes`,
`handoffs`, `briefings`, `dead-sessions` and `sessions`.

## The kinds of event

Agreed on 2026-12-04.

Each fact has one kind, so the state learns each fact from one place.

| Kind | Added when | Details |
| --- | --- | --- |
| `project-created` | a project is created | name; the key is the event's project |
| `project-archived` | a project is archived | none |
| `session-started` | a session takes the lead | agent, Claude Code session id; since AP-224, the folder it works in, when given |
| `session-seen` | a session makes a call that changes nothing else | none |
| `item-created` | an item is created or a defect is filed | item, kind, title, description |
| `item-claimed` | a session claims an item | item |
| `session-named` | a session gives itself a name, with a claim | name. Added on 2026-12-07, with AP-179: [session names](session-names.md), "A session is given a name when it claims work (AP-179)". |
| `item-released` | a claim is released by hand | item. Built on 2026-12-07, with AP-25: [the API](api-and-mcp.md), "The `manage` tool, a claim released and a cause recorded later (AP-25)". |
| `item-finished` | an item is marked done | item |
| `item-edited` | the title, description or kind changes | item, and of the three the new values that differ from the old ones |
| `item-archived` | an item is archived | item. Built on 2026-12-06, with AP-27. |
| `item-restored` | an archived item is brought back | item. Added on 2026-12-06, with AP-27. |
| `note-added` | a note is added to an item | item, text |
| `cause-recorded` | a defect's cause is recorded or corrected | item, cause item. Since AP-25 also added after the finish, by the `cause` address. |
| `order-set` | work items are put first in the order of open work | items, the ids of those work items in the order given. Built on 2026-12-06, with AP-26. |
| `telegram-switched` | Telegram is turned on or off for a project | on, true or false. Added on 2026-12-06, with AP-108: [Telegram](telegram.md), "The switch in the record, and its address (AP-108)". |
| `question-asked` | a session gives the portal a question for the human, while Telegram is on and connected | question, its number in the project; item, the work item the session holds, absent when none; text; options. Added on 2026-12-06, with AP-115: [questions on Telegram](telegram-questions.md), "A question is asked, answered and closed on the portal (AP-115)". |
| `question-answered` | a question that is open is answered | question; answer; where, `terminal` or `telegram`, and since AP-119 `page`, an answer given on the Activity page, recorded by no session as one on Telegram is. Added with AP-115. |
| `message-sent` | a session tells the human something that needs no answer | message, its number in the project; item, the work item the session holds, absent when none; text. Added on 2026-12-12, with AP-294: [a message from an agent](agent-messages.md). |
| `handoff-started` | a session starts its handoff. Added with AP-261: [the timeline](timeline.md), "A session whose handoff has started". | none |
| `handoff-recorded` | a session hands off | done, left, learned |

A call that records several facts adds one event for each. They are added together: all
of them, or none.

- **A claim that creates the item** adds `item-created` and `item-claimed`.
- **A claim that gives the session a name it does not have** adds `session-named` right
  before `item-claimed`, on a work item that exists and on a new one. A session that
  claims the work item it holds, with such a name, adds `session-named` alone. Since
  AP-179: [session names](session-names.md).
- **A start of a retrospective** adds `item-created`, `item-claimed` and
  `retrospective-started`, and a takeover `item-claimed` alone. Since AP-123:
  [the retrospective](retrospective.md), "Started, taken over and closed (AP-123)".
- **A finish** adds `item-finished`, a `note-added` when there is a closing note, and a
  `cause-recorded` when the item is a defect.
- **A handoff** adds `handoff-recorded`, an `item-finished` for each item it marks done,
  and a `note-added` for each unfinished item that "left" speaks of.

- **A finding recorded as rejected** adds `finding-recorded` and `finding-rejected`.
- **A finding recorded as for later** adds `finding-recorded` and a `note-added` on the
  work item it concerns. Since AP-56: [review findings](review-findings.md), "A finding
  for later (AP-56)".

An item's history is the events that name it. The exceptions are four. The first is `commit-recorded`:
it names work items and is no part of their history. Added on 2026-12-05, with AP-63.
Since AP-26, `order-set` is a second one: it names a list of work items and is in no
work item's history. Since AP-123, `retrospective-started` is a third. Unlike the two others it
names its work item as `item`, so it is left out by its kind: the history of a
retrospective's work item has its creation and its claim already. Since AP-115,
`question-asked` is a fourth: it names the work item its session held, and the
questions get a place of their own. Since AP-294, `message-sent` is a fifth, left out by
its kind as well: the feed and the Telegram page have the messages.

Cost and time capture adds kinds of its own. They were named on 2026-12-05, with the
telemetry intake:

| Kind | Added when | Details |
| --- | --- | --- |
| `model-request-reported` | Claude Code reports a request to the model | when it was made, model, effort, tokens by kind, estimated cost, duration, and the sub-agent's id and type if one made it |
| `tool-run-reported` | Claude Code reports a tool run | when it was made, tool, duration, size of input and of result in bytes, and the sub-agent's id if one made it |
| `sub-agent-finished` | Claude Code reports that a sub-agent ended | when it was made, the sub-agent's id, its type and its model |
| `prompt-reported` | Claude Code reports a prompt that is the human's, or one that cannot be told from a turn of the session's own because its text is not sent | when it was made, and `from`, `human` or `unknown`. Nothing of the prompt's text. Added on 2026-12-09, with AP-262: [when the human last spoke](human-and-context.md), "The prompts". |

Each is recorded as done by the session the report belongs to.
[Capture](capture.md) says which session that is, and which reports are dropped.

The portal's own overhead adds one more kind. It was named on 2026-12-05, with AP-7:

| Kind | Added when | Details |
| --- | --- | --- |
| `tool-call-measured` | the portal has answered a call of one of its MCP tools | tool, size of input and of result in bytes |
| `context-reported` | the status line script of the machine sends a share of the context used that differs from the session's last one | the share, a whole number of percent. Added on 2026-12-09, with AP-263: [how full a context is](human-and-context.md), "The context". |

`tool-call-measured` is recorded as done by the session that made the call, and
`context-reported` as done by the session the share is of. They are the two events of a
session that are not a sign of life, until the session hands off: after its handoff no
event is. [Capture](capture.md) says why.

Review findings add three kinds. They were named on 2026-12-05, with AP-36.
[Review findings](review-findings.md) has their rules.

| Kind | Added when | Details |
| --- | --- | --- |
| `finding-recorded` | a finding is recorded on a work item | item, found by, text, and what it counts against and the two runs when given. Since AP-56, the work item a finding for later concerns, in place of what it counts against. |
| `finding-rejected` | a finding is recorded as rejected, or a fault is rejected later | item, the finding's number |
| `finding-withdrawn` | a finding recorded by mistake is withdrawn | item, the finding's number |

Slices add six kinds. Three were named on 2026-12-05, with AP-50, `item-placed` on
the same day, with AP-51, and two on 2026-12-08, with AP-99.
[Epics and slices](epics-and-slices.md) has their rules, and the kinds that come with the
work items after it.

| Kind | Added when | Details |
| --- | --- | --- |
| `slice-created` | a slice is created | slice, title, description |
| `slice-edited` | a slice's title or description changes | slice, and of the two the new values that differ from the old ones |
| `slices-ordered` | the order of a project's slices is set | the slices, in order |
| `item-placed` | a work item is placed in a slice, moved to another, or taken out | item; slice, the one it is placed in, absent when it is taken out; from, the one it was in, absent when it was in none. Added with AP-51. |
| `slice-archived` | a slice is archived | slice. Added on 2026-12-08, with AP-99. |
| `slice-restored` | an archived slice is brought back | slice. Added with AP-99. |

Epics add five kinds: two named on 2026-12-05 with AP-78, `item-placed-in-epic` on the
same day with AP-79, and two on 2026-12-08, with AP-99.
[Epics and slices](epics-and-slices.md), "The rules in full", has their rules.

| Kind | Added when | Details |
| --- | --- | --- |
| `epic-created` | an epic is created | epic, title, description |
| `epic-edited` | an epic's title or description changes | epic, and of the two the new values that differ from the old ones |
| `item-placed-in-epic` | a work item is placed in an epic, moved to another, or taken out | item; epic, the one it is placed in, absent when it is taken out; from, the one it was in, absent when it was in none. Added with AP-79. |
| `epic-archived` | an epic is archived | epic. Added on 2026-12-08, with AP-99. |
| `epic-restored` | an archived epic is brought back | epic. Added with AP-99. |

Commits and branches add three kinds. The first two were named on 2026-12-05, with AP-63,
and `push-recorded` on the same day, with AP-64.
[Commits and pushes](commits-and-pushes.md) has their rules.

| Kind | Added when | Details |
| --- | --- | --- |
| `commit-recorded` | a state of the repository brings a commit the portal does not have | commit, parents, the first line of the message, author, the commit's time in whole seconds, the ids its whole message names, the branch it was first seen on when a branch had it, and arrivedPushed when a remote's branch had it |
| `branch-moved` | a state of the repository has a branch at another commit than the portal has for it, a new branch, or lacks a branch the portal has | name, remote when it is a remote's branch, tip; the tip is absent when the branch is gone |
| `push-recorded` | a state of the repository makes commits pushed that the portal held as not pushed and that were never pushed before | commits, the ids of those commits in the order they were recorded; branches, the remotes' branches of the state that have at least one of them, by remote and then by name. Added with AP-64. |
| `remote-recorded` | a state of the repository brings a remote on GitHub that the portal does not have or has with another web address, or lacks one the portal has; added on 2026-12-06, with AP-94 | remote, its name; web, its web address, left out when the remote is gone |

Since AP-94, a commit's id leads to the commit on GitHub, a fourth kind,
`remote-recorded`, is added after the `push-recorded` of its state. All four are recorded as done by an API caller. The commit's author is not the event's
"who", and when it happened is when the portal learned of it. One state adds all its
events together, or none: each `commit-recorded` first, then each `branch-moved`, then
the `push-recorded`, when the state pushes a commit. Added on 2026-12-05, with AP-64.

The retrospective adds a kind, named on 2026-12-06, with AP-123.
[The retrospective](retrospective.md), "The rules in full", has its rules. The four other
kinds that design names come with AP-125 and AP-126. AP-125 adds two of them, on
2026-12-06: [the retrospective](retrospective.md), "Kinds of fault, and findings sorted
into them (AP-125)". AP-126 adds the last two: "Suggestions, their states and their figure
(AP-126)". None of the four is in a work item's history.

| Kind | Added when | Details |
| --- | --- | --- |
| `retrospective-started` | a retrospective is started, not when one is taken over | retrospective, its number within the project; item, its work item |
| `kind-created` | a kind of fault is made; added with AP-125 | kind, its number within the project; name; belongs, what belongs under it |
| `findings-sorted` | findings change kind; added with AP-125 | findings: a list, each with item, number and kind, only those whose kind changes |
| `suggestion-made` | a suggestion is made; added with AP-126 | suggestion, its number within the project; retrospective; kind; text |
| `suggestion-state-set` | a suggestion's state is set; added with AP-126 | suggestion; state, in-effect, helped or withdrawn; commit for in-effect, or why for the two others |
| `clone-located` | the project's clone becomes known, or moves; added with AP-225 | folder, the clone's main folder: [worktrees](worktrees.md), "Where a clone is" |
| `worktree-made` | a worktree is made; added with AP-227 | name; branch; folder; head; steps, none, ran or failed; where, page or terminal, when it has one: [worktrees](worktrees.md), "What is recorded" |
| `worktree-brought-up-to-date` | a worktree is brought up to date; added with AP-227 | name; branch; from and to, the commits it was at before and after; steps; where, when it has one |
| `worktree-removed` | a worktree is removed, or a branch of its name with no worktree; added with AP-227 | name; branch; head, the commit it was at; where, when it has one |

## What the events describe

| Thing | What it is | What is kept about it |
| --- | --- | --- |
| Project | One software project. | Name and short key. Archived, never deleted. |
| Work item | One piece of work in a project. | Kind (feature, defect or task), title, description, status, place in the order of open work, and the slice and the epic it is in, if any. |
| Session | One sitting of an agent on one project, from lead to handoff. | Which agent it is, when it started, how it ended: by handoff, or found dead. |
| Run | One agent at work inside a session: the main agent, or a sub-agent it started. | Model and effort. A session has one main run and any number of sub-agent runs. |
| Usage | Tokens spent. | Recorded against a run, with the model and effort in force at the time. |
| Claim | A session holding a work item. | When it began and when it ended. |
| Handoff | What a session leaves for the next one. | What was done, what is left, what was learned. |
| Note | A remark on a work item. | Its text, who wrote it and when. |
| Defect | A work item of kind defect. | Besides the usual: when it was found, and which work item caused it. |
| Slice | A group of work items that ends in something a human can see or do. | Its number within the project, title, description and place in the order of the project's slices. Added on 2026-12-05, with AP-50. Since AP-99 it can be archived and brought back, and keeps its work items. |
| Epic | A group of work items by what the work is for. | Its number within the project, title and description. Added on 2026-12-05, with AP-78. Since AP-99 it can be archived and brought back, and keeps its work items. |
| Finding | A fault caught in a work item before it is done, or a report of one that was rejected. | Its number within the work item, who found it, whose work it counts against or that it was rejected, the run of each side when it was named, one line of text, and when. Since AP-56, or that it is for later, with the work item it concerns. |
| Commit | One commit of a project's repository, as git made it. | Its id, its parents, the first line of its message, its author's name, its time, the branch it was first seen on, and the ids of work items its message names. Never removed. Its state, pushed, not pushed or no longer on a branch, is worked out from where the branches stand. Added on 2026-12-05, with AP-63. |
| Branch | A branch of the clone, or of a remote that the clone knows. | Its name, its remote when it has one, and the commit at its tip. It is one by its name and its remote together. Added on 2026-12-05, with AP-63. |
| Remote | A remote of the clone whose address is on GitHub. Added on 2026-12-06, with AP-94. | Its name and its web address. It is one by its name, within its project. |
| Retrospective | One look back on a project's record, which changes how the agents work. Added on 2026-12-06, with AP-123. | Its number within the project, its work item, the session that started it and when. It is under way while its work item is started, and only the newest can be. |
| Kind of fault | A name for faults that are alike, made by a retrospective. Added on 2026-12-06, with AP-125. | Its number within the project, its name, and one line that says what belongs under it. A fault or a rejected finding is under one kind, the one its newest sorting gave it, or under none. |
| Suggestion | One change to how the agents work, made by a retrospective. Added on 2026-12-06, with AP-126. | Its number within the project, the retrospective that made it, one line that says what to change, the kind of fault it is about, its state, made, in effect, helped or withdrawn, the commit that put it into effect, and why it was judged. |

### Id of a work item

The project's short key and a number counted within the project, such as `AP-12`. A
project's first item is number 1.

### Status of a work item

- **Open:** nobody has worked on it.
- **Started:** it has been claimed at least once and is not done.
- **Done:** an agent handed it off as finished.
- **Archived:** removed from view, still in the record. Built on 2026-12-06, with AP-27:
  only an open item, or a started one that no session holds, is archived, and an
  archived one can be brought back to the status it had. It is left out of every list
  and every count of items. [The API](api-and-mcp.md), "Archiving a work item", has the
  rules.

A defect found in done work does not reopen that work. It is a new work item that points
back to it.

### Order of open work

The open items of a project have an order. It is set through an agent or the API, and it
decides which items a briefing shows first.

Built on 2026-12-06, with AP-26. Until an order is set, the open items are in the order
they were created. An order names the open items that go first, and the others follow in
the order they had among themselves. An item created later goes last, and an item that
is claimed leaves the order. It is one list, in which a slice has no part, and an item's
own answer has no key for its place. [The API](api-and-mcp.md), "The order of open work", has the
rules in full.

## How the pieces relate

- A project has many work items and many sessions.
- A session has one main run, any number of sub-agent runs, and at most one handoff.
- A run has many usage entries.
- A work item has any number of notes, and any number of findings.
- A claim joins one session to one work item for a stretch of time.
- A defect points to the work item that caused it, or to none while the cause is unknown.

## Claims

A claim does two jobs with one action:

- **It is the lock.** Other agents see that the item is taken.
- **It is the mark.** It says which item the session is working on, so that cost and time
  reach the right item.

A session holds one claim at a time. Claiming another item ends the claim on the previous
one. A claim also ends when the agent marks the item done, at handoff, or when the session
is found dead. Since AP-25 it also ends when it is released by hand, by any session or
through the API: the item stays started and is held by no session.

## How cost and time reach a work item

- While a session holds a claim, the usage of all its runs belongs to the claimed item.
  This includes sub-agents, even one that was sent to do something else.
- Usage outside any claim stays with the session as unassigned: taking the lead, handing
  off, talking with the human.
- An item worked on by several sessions adds them up. Its totals are kept apart by model
  and effort, so the item shows the mix that produced it.
- Elapsed time runs from the event that created the item to the event that marked it
  done.
- Agent working time and waiting come from inside the claims. How they are told apart is
  settled in part 3, cost and time capture.

## How a defect reaches a model and an effort

1. Anyone files the defect: an agent, or a human through the API. Its cause is unknown.
2. The agent that fixes it records the cause: the work item that introduced the fault.
3. The portal follows the chain: defect, cause item, the claims on that item, their runs,
   and so their models and efforts.

A defect has one cause item, or none while the cause is unknown. The defect counts
against the cause item. When several models worked on that item, the portal shows the mix
and does not single one out.

From the same events:

- **How long a defect lived:** from when the cause item was marked done to when the defect
  was filed.
- **Share of time spent fixing defects:** time on items of kind defect, over time on all
  items.
