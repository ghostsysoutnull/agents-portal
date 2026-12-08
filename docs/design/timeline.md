# The timeline

Design part 13. Agreed on 2026-12-07, with AP-170. The `timeline` address is built, with
AP-174; the panel is not built yet. The
[scope](../scope/scope.md), "The timeline", says what it is, and this doc says how it
works. Its look and its motion were agreed on 2026-12-07 on a sample, with AP-163.

The exact rules of each work item are written into this doc when the work item is
built, as in parts 10 and 11.

## The sample

- **Live:** `python3 tools/activity-timeline-sample.py`, then
  `http://127.0.0.1:4290/projects/AP/activity`. It shows the running portal's Activity
  page with the panel added, and changes nothing. The portal's own page, on port 4270,
  does not have the panel until it is built. It is a thing to look at until then, and no
  service: the portal needs no program beside it.
- **Saved:** [samples/activity-timeline-look.html](samples/activity-timeline-look.html),
  as it was when the human agreed it. Open it in a browser; nothing in it updates.
- **Its spacing, sizes, colours and motion are the rules.** This doc has only what the
  sample cannot show.

**Where the portal differs from the sample**

- **Nothing is hatched.** The sample knew how busy a run was only from when it started
  to watch, and hatched the time before. The portal has it from its record.
- **The line "A sample, not the portal. It has watched since …" goes.**
- **The page's address takes `minutes`,** where the sample took `window`.

## What is new for the portal

- **One REST address, `timeline`.** It answers the last minutes of a project's live
  sessions, step by step.
- **The Activity page reads it,** beside `activity`, and shows it as its first panel.
- **Nothing else.** No new kind of event, no new tool, nothing an agent does, and
  nothing recorded. The answer of `activity` stays as it is, byte for byte.

## The `timeline` address

`GET /api/projects/{project}/timeline?minutes=5`

The rules of AP-174, the portal answers the last minutes of the live sessions, written on
2026-12-07, when it was built.

- **`minutes`** is exactly one of the texts `2`, `5`, `10` and `30`. Left out, it is 2.
  Any other value, an empty one too, is refused with 400 before the project is looked
  for, by the same check that refuses a `days` of `totals`
  (`src/api/totals-address.ts`). Given more than once, the first counts, and no test
  pins that.
- **A project that does not exist** is refused with 404, as on `activity`.
- **Reading it adds no event,** and is nobody's sign of life. With `session` in the
  address it is that session's sign of life, and an unknown session is refused before
  the `minutes` are looked at, as on every address that is read.

**A step** is 5 seconds of the clock, from a second that divides by 5: `:00`, `:05`,
`:10`. A time at `:05.000` is in the step of `:05`, and one at `:04.999` in the step of
`:00`. The window's steps run from the one that holds `from` to the one that holds
`asOf`, both included. So the first step can begin up to 5 seconds before `from`, and a
report made in those seconds counts, while `happened` and the choice of the runs are cut
at `from` itself. That is accepted: the panel draws whole cells.

**The answer**

- **`asOf`:** the time of the answer, the clock's. **`minutes`:** as asked, a number.
  **`from`:** `asOf` less the minutes. **`stepSeconds`:** 5.
- **`sessions`:** the live sessions, oldest first, as `activity` lists them. A session
  that handed off or was found dead is not in it. Each has:
  - **`session`**, as on `activity`, and when it holds a work item **`item`**, with
    `id`, `kind` and `title` alone, and **`heldSince`**.
  - **`runs`:** the session's runs that have not finished, and those whose `finishedAt`
    is at or after `from`, in the order of its runs on `activity`: the main run, then
    the sub-agents' in the order they began. Each has `subAgentId` and `subAgentType`
    when it is a sub-agent's and they are known, `startedAt`, and those of `finishedAt`,
    `startedAgainAt` and `lastReportAt` that it has, as on `activity`. It has no
    `usage`, no `workingMs` and no `lastToolRun`. And **`steps`**, below.
  - **`happened`:** what the session did in the window, oldest first: each entry the
    feed would have with this session and an `at` at or after `from`, with the keys and
    the values the feed gives it, a commit's with the session the feed gives it. Entries
    of one moment are in the order they were recorded. A sub-agent's start and end are
    left out: the run's bar has its start and its latest end. There is no limit of 50. What no session did, such as a push or what
    an API caller did, is in no session's `happened`.

**When a run reported**

A run's `steps` has one entry for each step of the window in which a model request or a
tool run of that run was reported, oldest first. A report counts in the step that holds
the time it was made, however much later it was recorded. A report recorded before the
window's first step is not read, so that the cost follows the window and not the
record: on one machine a report is never recorded before it was made. A report with no sub-agent is the main
run's; one with a sub-agent's id is that sub-agent's run's.

- **`at`:** the start of the step.
- **`requests`** and **`outputTokens`:** the count and the output tokens of the model
  requests made in the step. Both are 0 for a step with tool runs alone.
- **`tools`:** the names of the tools whose run was made in the step, each once, in the
  order their reports were recorded. Empty for a step with model requests alone.
- **`recordedAt`:** when the newest of the step's reports was recorded.

A step with no report has no entry. This is what the sample showed, and the human agreed
it. Lighting a cell for the whole time a request or a tool run was under way, which the
record could tell, would change that look, and is a later choice.

**Where it is read.** The record has one class for it, `Timeline`, in
`src/record/timeline.ts`, which `assembleRecord` puts into the record as `timeline`. Its
`getOf(project, minutes)` answers `asOf`, `from` and, for each live session, its number,
its `runs` and its `happened`. The address reads the live sessions once more, as
`activity` does, and answers a lane for each session that both reads have, with its
`session`, `item` and `heldSince` from that read. The lead's failing tests
are in `test/record/timeline.test.ts`.

**What it may cost**

- **0.3 seconds or less** on the record grown to 100,000 entries, as the middle of five
  answers, with 30 minutes that hold reports. `tools/time-answers.sh` gains the address.
  Its clock stands an hour after the copy's last entry, where every window is empty, so
  for this address it stands at the last entry.
- **It keeps nothing new.** It reads the runs, the claims and the work items from what
  the answers keep, [the records](records.md), "What the answers keep", and the reports
  and the feed's entries from the log, as the feed does. No test can see a time, so the
  developer and the lead measure it before the commit, and the lead writes the figures
  here.
- **Measured on 2026-12-07,** on a copy of this build's record of 36,984 entries grown to
  100,000, for `timeline?minutes=30`, as the middle of five: 0.15 seconds by the
  developer, and 0.28 seconds by the lead with the machine busy, in a run in which
  `activity` took 0.30 seconds where it takes 0.13 on a quiet machine.

## The panel

It is the first panel of the Activity page, above Work, inside the part of the page
that its script puts in place every 5 seconds.

- **The page's address takes `minutes`:** `/projects/AP/activity?minutes=5`. Left out,
  it is 2. A value that is not one of the four gets the page as with 2. The page's
  script asks for the page's own address, so the minutes stay while it updates.
- **The page reads `timeline` with those minutes, after `activity`.** The two answers
  are of two moments, a few milliseconds apart. Everything in the panel is counted from
  the `asOf` of `timeline`.
- **The heading** is "Timeline" and a count: "6 sessions live, 2 sub-agents running",
  and "1 session live, 1 sub-agent running" for one of each. A sub-agent is running
  while its run has no `finishedAt`.
- **With no live session** the panel has its heading, with "0 sessions live, 0
  sub-agents running", and one muted line: "No session is live."
- **The switch** reads "The last", then "2 min", "5 min", "10 min" and "30 min". The one
  shown is plain and lit, and each other one is a link to the page with those minutes.
- **The clock times above the lanes** stand at every 30 seconds with their seconds for 2
  minutes, at every minute for 5 and 10, and at every 5 minutes for 30, as clock times
  of the machine the portal runs on.
- **A lane's head:** a dot, "Session 37", then the work item it holds as the id, linked,
  its kind as a mark and its title, and on the right "held for 44 min". A session that
  holds nothing reads "holds nothing", muted, with no length.
- **The row "what happened"** has a mark for each entry of `happened`, at its time:

  | What | Sign | Colour |
  | --- | --- | --- |
  | A work item claimed | ▶ | amber |
  | A work item finished | ✓ | green |
  | A finding recorded | ◆ | red |
  | A finding rejected or withdrawn | ◇ | red |
  | A defect filed, or its cause recorded | ▲ | red |
  | A commit | ● | violet |
  | A note | ✎ | grey |
  | The session took the lead or came back | ○ | grey |
  | Anything else | · | grey |

  Under the pointer a mark says its time, the feed's word for it, its work item, and the
  first 140 characters of its text or of the commit's message.
- **A run's row:** the run's mark, as the section "Work" writes it. Its bar runs from
  its `startedAt`, or the left edge, to its `finishedAt`, or the right edge. A run at
  work again after an end has one bar from its first start; the time between shows as
  bar with no lit cell.
- **A cell** is lit for each entry of `steps`, brighter with more `outputTokens`, in the
  four levels of the sample: none, under 500, under 2,000, and from 2,000 on. Under the
  pointer it says its time, the model requests and output tokens reported in it, and
  the tools.
- **On the right of a run's row:** "36 s ago" from its `lastReportAt`, "finished" and
  the clock time for a finished run, and "no data" for a run with no report.
- **A run reports** while it is not finished and its `lastReportAt` is at most 15
  seconds before `asOf`. Its dot at the right edge is filled and beats, and dashes flow
  along its bar. Otherwise the dot is hollow and still. A finished run has no dot.
- **A session's dot** is green and beats while one of its runs reports, and is hollow
  otherwise.
- **What is new shows itself once:** a cell whose `recordedAt` is at most 6 seconds
  before `asOf`, and a mark whose `at` is.
- **Without telemetry** a session's lane has its head, its marks, and its main run's
  bar with no lit cell and "no data".
- **With the system's setting for less motion** nothing moves. Everything is shown.
- **No test pins a style or a motion.** The tests pin the words, the marks, the links,
  which cells and marks are there and where in time, and what is marked as reporting
  and as new.

## What it cannot show

These follow from [capture](capture.md), as "What 'live' cannot show" in
[the pages](pages.md) does.

- **Whether a run is working at this moment.** A report comes after the work it tells
  of. A run in a long model request has a hollow dot and no lit cell until the report
  comes, and then one cell lights where it came.
- **A sub-agent's first seconds.** Its run begins with its first report.
- **A session that waits for the human** looks like one that thinks: a bar with no lit
  cell. The third work item below changes that.
- **What the pointer said** is gone at the next update, 5 seconds later at most.

## Left out

- **Sessions that ended.** A session that hands off or is found dead leaves the
  timeline at the next update. The panel Sessions has those found dead.
- **What no session did:** a push, and what an API caller did. The feed has them.
- **More than 30 minutes,** and a stretch of time that is not the last.
- **Tokens and money.** The cards of the sessions have them.

## The work items

Agreed on 2026-12-07: the human said to build the timeline into the portal as the sample
looks, and to show when a session waits for an answer. They are on the portal, in slice 19,
"You watch several sessions work side by side, on a timeline".

1. **AP-174, the portal answers the last minutes of the live sessions, step by step.** The
   `timeline` address, with its cost measured. You see nothing new on a page yet; it is
   what the panel is made from. Built on 2026-12-07.
2. **AP-175, the Activity page shows a timeline of the live sessions.** The panel, with its
   lanes, bars, cells, marks, switch and motion. You see several sessions side by side
   as they work, on the real page. The sample's program is removed once the panel is
   live on the portal, so that the timeline is never gone from the human's sight: on
   2026-12-07 the human said not to remove the graph, and that the portal should need
   no program beside it. The saved sample stays.
3. **AP-176, the timeline shows when a session waits for your answer.** A mark where a question
   was asked and one where it was answered, and the time between as a band on the
   session's lane. You see at a glance which sessions wait for you. It comes after the
   feed has the lines of a question, and its rules are written then.
