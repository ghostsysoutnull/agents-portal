# The timeline

Design part 13. Agreed on 2026-12-07, with AP-170. The `timeline` address is built, with
AP-174, and the panel with AP-175, with each run's model and effort and the switch that
hides them, which the human added on the sample that day. A session that waits for
the human's answer is shown since AP-176, built on 2026-12-08. A session whose handoff
has started says so, agreed on 2026-12-09 with AP-261 on a sample, and built that day. The
[scope](../scope/scope.md), "The timeline", says what it is, and this doc says how it
works. Its look and its motion were agreed on 2026-12-07 on a sample, with AP-163.

The exact rules of each work item are written into this doc when the work item is
built, as in parts 10 and 11.

## The sample

- **Live, until 2026-12-08:** a small program beside the portal, on port 4290, drew the
  panel onto the portal's Activity page, for the human to look at and change until the
  portal had it. It was no service: the portal needs no program beside it. It was
  removed with AP-185, once the human had the whole of it on the portal's own page. Its
  last form is `git show 05f53d3:tools/activity-timeline-sample.py`.
- **Saved:** [samples/activity-timeline-look.html](samples/activity-timeline-look.html),
  as it was when the human agreed it, and saved again on 2026-12-07 with each run's
  model and effort, which the human agreed then. Open it in a browser; nothing in it
  updates.
- **Its spacing, sizes, colours and motion were the rules** the panel was built from.
  Since the panel is built, its own styles, in `src/pages/timeline-styles.ts`, are the
  look, and a change to the look is agreed on the running page or on a new sample.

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
  nothing recorded. Since AP-261, one kind of event and one tool:
  "A session whose handoff has started" below. The answer of `activity` stays as it is, byte for byte.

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
  **`from`:** `asOf` less the minutes. **`stepSeconds`:** 5. Since AP-256,
  **`spending`**, after `stepSeconds`, and one in each lane after `questions`: the
  money, the output tokens and the count of the model requests of 60 seconds, for the
  project now and over the window, and for each session now, as
  [the speedometer](speedometer.md) has it.
- **`sessions`:** the live sessions, oldest first, as `activity` lists them. A session
  that handed off or was found dead is not in it. Each has:
  - **`session`**, as on `activity`, and when it holds a work item **`item`**, with
    `id`, `kind` and `title` alone, and **`heldSince`**. Since AP-262,
    **`humanSpokeAt`**, when it is known, as on `activity`. Since AP-263,
    **`context`**, when it has tokens or a share, as on `activity`.
  - **`runs`:** the session's runs that have not finished, and those whose `finishedAt`
    is at or after `from`, in the order of its runs on `activity`: the main run, then
    the sub-agents' in the order they began. Each has `subAgentId` and `subAgentType`
    when it is a sub-agent's and they are known, `startedAt`, and those of `finishedAt`,
    `startedAgainAt` and `lastReportAt` that it has, as on `activity`. It has no
    `usage`, no `workingMs` and no `lastToolRun`. Since AP-175 it has **`models`:**
    each model and effort the run made model requests with, over the whole run and not
    the window alone, as `model`, `effort` when it is known, and `requests`, the one
    with the most requests first, and those with as many in the order of `usage` on
    `activity`. A run with no model request yet has an empty list. And **`steps`**,
    below.
  - **`happened`:** what the session did in the window, oldest first: each entry the
    feed would have with this session and an `at` at or after `from`, with the keys and
    the values the feed gives it, a commit's with the session the feed gives it. Entries
    of one moment are in the order they were recorded. A sub-agent's start and end are
    left out: the run's bar has its start and its latest end. There is no limit of 50. What no session did, such as a push or what
    an API caller did, is in no session's `happened`.
  - **`questions`,** since AP-176: the session's questions to the human that wait, and
    those that were answered or closed at or after `from`, oldest first, each as the
    `questions` address gives it, without its `session` and its `options`. A question
    asked before the window that still waits is among them. A session with none has an
    empty list. The record's `getOf` gives each question whole, and the address leaves
    the two keys out. The questions are read in the pass over the record that reads the
    steps, not in one more, and the cost is measured again.
  - **A question's lines of the feed are in no `happened`,** as a sub-agent's start and
    end are not: once [the Telegram page's design](telegram-page.md), "The feed", is
    built, the feed has a line for a question asked and one for its answer, and the
    question's own marks say both.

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
its `runs`, its `happened` and, since AP-176, its `questions`. Since AP-256 it also
answers the project's `spending` and each session's, read in the same pass by a class
of its own, `SpendingReading`, in `src/record/spending-reading.ts`, with the lead's
failing tests in `test/record/timeline-spending.test.ts`. The address reads the live sessions once more, as
`activity` does, and answers a lane for each session that both reads have, with its
`session`, `item` and `heldSince` from that read. The lead's failing tests
are in `test/record/timeline.test.ts`, and those of the questions in
`test/record/timeline-questions.test.ts`.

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
- **Measured again on 2026-12-08,** with the questions of AP-176 read in the same pass,
  on a copy of 39,229 entries grown to 100,000: 0.15 seconds by the lead, in a run in
  which `activity` took 0.18, and 0.13 by the reviewer.

## The panel

The rules of AP-175, the Activity page shows a timeline of the live sessions, written on
2026-12-07, when it was built. The sample has the look and the motion: its markup, its
styles and its sizes are taken over as they are, from the saved sample and from the
sample's program as it was then, but for "Where the portal differs from the sample"
above.

It is the first panel of the Activity page, above Work, inside the part of the page
that its script puts in place every 5 seconds.

- **The page's address takes `minutes`:** `/projects/AP/activity?minutes=5`. Left out,
  it is 2. A value that is not one of the four gets the page as with 2, and of two
  values the first counts. That differs from the Quality page, which refuses a wrong
  period, and is meant: this is the page the human keeps open. The page's script asks
  for the page's own address, so the minutes stay while it updates.
- **The page reads `timeline` with those minutes, after `activity`.** The two answers
  are of two moments, a few milliseconds apart. Everything in the panel is counted from
  the `asOf` of `timeline`, and the panel runs from its `from` at the left edge to its
  `asOf` at the right. A project that does not exist gets the page it got before, and
  `timeline` is not read.
- **The heading** is "Timeline" and a count: "6 sessions live, 2 sub-agents running",
  and "1 session live, 1 sub-agent running" for one of each. A sub-agent is running
  while its run has no `finishedAt`.
- **With no live session** the panel has its heading, with "0 sessions live, 0
  sub-agents running", and one muted line: "No session is live."
- **The switch** reads "The last", then "2 min", "5 min", "10 min" and "30 min". The one
  shown is plain and lit, and each other one is a link to the page with those minutes,
  written into the address for 2 minutes too.
- **The switch for the models** stands after it: "Models", then "shown" and "hidden",
  made as the first switch is. The page's address takes `models`: with `models=hidden`
  no run has its model and effort written, and with anything else, or without it, each
  has. Each link of either switch keeps what the other switch holds, and writes
  `models` into the address only when they are hidden:
  `/projects/AP/activity?minutes=5&models=hidden`. It stays while the page updates, as
  the minutes do. Nothing remembers it beyond the address.
- **The clock times above the lanes** stand at every 30 seconds with their seconds for 2
  minutes, at every minute for 5 and 10, and at every 5 minutes for 30, as clock times
  of the machine the portal runs on. A time within 4% of the width from either edge is
  left out, and a thin line runs down through every row at each time. Every clock time
  of the panel is the time alone, with no date, across midnight too.
- **A lane's head:** a dot, "Session 37" as a link to the session's page, as every
  session named on a page is, then the work item it holds as the id, linked, its kind
  as a mark and its title, and on the right "held for 44 min". A session that holds
  nothing reads "holds nothing", muted, with no length, and its "Session 37" is muted.
  Since AP-264, the time since the human spoke and the context stand before "held for",
  in columns: [when the human last spoke](human-and-context.md), "What the page shows".
- **The row "what happened"** has a mark for each entry of `happened`, at its time:

  | `what` | Sign | Word | Colour |
  | --- | --- | --- | --- |
  | `item-claimed` | ▶ | claimed | amber |
  | `item-finished` | ✓ | done | green |
  | `finding-recorded` | ◆ | finding | red |
  | `finding-rejected` | ◇ | finding rejected | red |
  | `finding-withdrawn` | ◇ | finding withdrawn | red |
  | `defect-filed` | ▲ | defect | red |
  | `cause-recorded` | ▲ | cause of a defect | red |
  | `commit-recorded` | ● | commit | violet |
  | `note-added` | ✎ | note | grey |
  | `session-took-lead` | ○ | took the lead | grey |
  | `session-came-back` | ○ | came back | grey |
  | Anything else | · | change | grey |

  Under the pointer a mark says, joined by " · ": its time as a clock time with seconds,
  its word, its work item's id, or the ids of its `items` joined by ", ", and
  the first 140 characters of the first of its `text`, its `message` and its
  `itemTitle` that it has. A part it does not have is left out. Marks less than 1.6%
  of the width apart stand in turn a little higher and a little lower, as in the
  sample. A work item's finish is recorded with its closing note, which would put
  a ✎ on its ✓: a `note-added` of the same work item as an `item-finished` of the lane,
  at most 1 second before or after it, has no mark.
- **A run's row:** the run's mark, as the section "Work" writes it. Its bar runs from
  its `startedAt`, or the left edge, to its `finishedAt`. A running run's bar goes on
  20 seconds past the right edge, so that the drift opens no gap. A run at
  work again after an end has one bar from its first start; the time between shows as
  bar with no lit cell.
- **A cell** is lit for each entry of `steps`, brighter with more `outputTokens`, in the
  four levels of the sample: none, under 500, under 2,000, and from 2,000 on. Under the
  pointer it says, joined by " · ": the clock time of its `at`; with requests, "1 model
  request, 20 output tokens" or "2 model requests, 1,500 output tokens"; and with
  tools, their names joined by ", ". The first step can begin before `from`: its cell
  begins left of the edge and is cut there.
- **A run's model and effort** stand inside its row, over its bar and its cells, as one
  line of text made from `models`: each as the model's name without a leading
  `claude-`, then " · " and the effort when it is known, the first plain and each other
  one after " + " and dimmer: "sonnet-5-5 · medium + haiku-5-5 · low". A run with no
  model has no text, and no run has one while the models are hidden. The text goes from the lane's left end to its right end and back,
  14 seconds each way, and stands where the clock says it is by now: it is 28 seconds
  for there and back, and it starts as many seconds in as the seconds of `asOf` since
  1970 leave when divided by 28, so that it does not jump back when the page is made
  anew. A finished run's text stands still at the left end, dimmer. Under the pointer
  it says each one's requests, joined by ", ": "sonnet-5-5 · medium: 36 model
  requests, haiku-5-5 · low: 1 model request".
- **On the right of a run's row:** "no data" for a run with no report, finished or not;
  else "finished" and the clock time for a finished run, and "36 s ago" from its
  `lastReportAt` for a running one.
- **A run reports** while it is not finished and its `lastReportAt` is at most 15
  seconds before `asOf`. Its dot at the right edge is filled and beats, and dashes flow
  along the last 40% of the window of its bar. Otherwise the dot is hollow and still. A
  finished run has no dot.
- **A session's dot** is green and beats while one of its runs reports, and is hollow
  otherwise.
- **What is new flashes:** a cell whose `recordedAt` is at most 6 seconds before
  `asOf`, and a mark whose `at` is. The page is made anew about every 5 seconds, so a
  cell or a mark can flash twice, and with a slow answer not at all. That is accepted,
  as in the sample.
- **Under the lanes, the legend,** in the sample's words and order, without the hatching:
  "a run, from its start to its end", "it reported in those 5 seconds, brighter with
  more output", the signs with the words claimed, done, finding, defect, commit and
  note, "it reported in the last 15 seconds", and "The right edge is now. A report comes
  after the work it tells of."
- **Under the pointer,** a run's dot says "It reported in the last 15 seconds." or
  "Running, with no report in the last 15 seconds.", and a session's dot "A run of it
  reported in the last 15 seconds." or "No run of it reported in the last 15 seconds."
- **The styles** go where the other pages' styles are, in the one sheet of all pages,
  and the panel needs no script of its own.
- **Without telemetry** a session's lane has its head, its marks, and its main run's
  bar with no lit cell and "no data".
- **With the system's setting for less motion** nothing moves. Everything is shown, and
  a run's model and effort stand at the left end.
- **No test pins a style or a motion.** The tests pin the words, the marks, the links,
  which cells and marks are there and where in time, and what is marked as reporting
  and as new. A place in time is read from the `left` the markup gives a cell, a mark
  or a bar, as a share of the width.

## A session that waits for an answer

The rules of AP-176, the timeline shows when a session waits for your answer, written on
2026-12-07, when it was built, and agreed that day on the sample, whose markup and
styles for it are taken over as they are: `tl-wait`, `tl-open`, `tl-q` and `tl-waits`.
The panel is made from the `questions` of each session on `timeline`. The design first
said it would come from the feed's lines of a question; it does not, because a question
asked before the window that still waits would be in no line of the window.

- **A band for each question** lies in the row "what happened", behind its marks, from
  the question's `askedAt`, or the left edge, to its `answeredAt` or `closedAt`. The
  band of a question that waits goes on 20 seconds past the right edge, as a running
  run's bar does, and moves. Under the pointer it says, joined by " · ": "Question 47",
  "waited 25 s", counted from its `askedAt`, also when that is before the window, to
  its end or, while it waits, to `asOf`, and the first 140 characters of the first
  line of its text, with the white space at the text's start taken off first, so that
  the line is never empty.
- **A "?"** stands where the question was asked, when that is in the window. Under the
  pointer: its clock time, "Question 47 asked", and the same first line.
- **Where a question ended** stands "↵" for one that was answered, and "×" for one
  closed with no answer. Under the pointer: its clock time, then "Question 45 answered
  at the terminal: " or "Question 45 answered on Telegram: " and the first 140
  characters of the answer, or "Question 45 closed with no answer". A question closed
  because its session asked again has no end mark: the "?" of the next question stands
  at that very moment, and a "×" would lie under it. Its band ends there all the same.
  So a lane has a "×" only for a session that was found dead and came back. A question asked and answered in the same second has a band with no
  width, and its end mark is written after its "?" and lies on it.
- **These marks** are amber and bold, flash when new as the other marks do, by their
  own time, and take no part in the stepping up and down of marks close together.
- **The lane's head** of a session with a question that waits says "? waits for your
  answer, for 25 s", in amber, before "held for 44 min" and, since AP-264, before the
  time since the human spoke and the context, counted from that question's
  `askedAt` to `asOf`. A session that holds nothing says it too, after "holds nothing"
  and at the right. A session has at most one question that waits: asking again closes
  the one before.
- **The legend** gains, before its last sentence: the band, "?", "a question waits for
  your answer, to its answer" and "↵".
- **With the system's setting for less motion** the band of a question that waits does
  not move.

## A session whose handoff has started

The rules of AP-261, the timeline says when a session's handoff has started, agreed on
2026-12-09 on [samples/handoff-on-timeline-look.html](samples/handoff-on-timeline-look.html),
and built that day. Its lane for session 74 is the look, and its markup and styles for it
are taken over as they are: `tl-ho-text` and `tl-hoev`. The human chose plain words
over a pill, and to keep the lane's end as it is.

- **The portal learns it from the agent.** The `/handoff` skill's first step, before
  step 1, calls the tool `handing_off` with the session alone. The tool posts `{}` to
  `POST /api/projects/{project}/sessions/{session}/handing-off`, which records one
  event, `handoff-started`, done by the session, with no details, and answers with
  `handoffStartedAt` and, as every call that names a session, `cameBack` when it has one. The tool answers "Session 12 has started its handoff."
- **Who may call it:** as the handoff's own address, `#handOff` in
  `src/api/session-addresses.ts`: `recordSignOfLife` goes first, so a session unknown
  or ended is refused as on every call that names a session, and one taken for dead
  comes back. The event is a sign of life, as every event a session does:
  `src/record/sign-of-life-showing.ts` needs no change.
- **A second call** while the first stands records nothing and answers the first time.
  "Stands" is the next rule.
- **A handoff stands** from its `handoff-started` until the session's next
  `item-claimed` that is not a claim regained, which takes the session back to work; a
  later `handing_off` starts a new one. A claim regained is the `item-claimed` that
  `#cameBackTo` in `src/record/signs-of-life.ts` records when a session taken for dead
  comes back: the `item-claimed` that comes straight after, in the log's order, the
  `session-seen` that brought the session back, for the item its claim lapsed on. Times
  do not tell it: the real clock gives each event of one `addAll` its own time, and a
  fixed clock gives a session's own claim the time of its `session-seen`. A claim
  regained does not end the handoff. Found dead, the session is not live and has no lane. If it
  comes back, as after the computer slept, its handoff stands again, since it most
  likely still is handing off.
- **What it cannot catch:** a session that goes back to work without a new claim, such
  as one that claims again the work item it holds, which records no `item-claimed`
  (`Claims.begin` in `src/record/claims.ts`), still says "Handing off started".
- **`timeline` answers it:** a session whose handoff stands has `handoffStartedAt`, the
  time of its `handoff-started`. Any other session has no such key. It is read in the
  same pass over the log as the reports and the questions (`src/record/timeline.ts`).
- **No reader of the feed sees it.** The event makes no line in the feed
  (`src/record/activity-feed.ts` answers none for a kind it does not name), so no line
  on the Activity page, the Session page or the Item page, and no message on Telegram.
  The answer of `activity` stays as it is.
- **The lane's head** says "Handing off started", in teal, `tl-ho-text`, right after the
  session's name: before the work item when the session holds one, and in place of
  "holds nothing" when it holds none. The lane is not `tl-quiet` then, so the name is
  not muted, as in the sample. Under the pointer: "Its handoff started at
  20:12:20, 59 s ago.", the clock time as the marks write it and the time since as the
  head's "held for" counts it, against `asOf`. What else the head says stays as it is.
- **A "⇥"** stands in the row "what happened" at `handoffStartedAt`, when that is in the
  window, `tl-ev teal tl-hoev`. It is bold, flashes when new as the other marks do, by
  its own time, takes part in the stepping up and down of marks close together, and
  under the pointer says its clock time and "started its handoff", joined by " · ", as
  the sample. It is put among the row's entries by its time, after any entry of the
  same moment.
- **The styles** are the sample's `.teal`, `.tl-ev.teal`, `.tl-ho-text` and
  `.tl-ev.tl-hoev`. Its `.mark.teal`, `.tl-ho-live` and the blink belong to the pill,
  which the human did not choose, and are not taken.
- **The legend** gains, after the note: "⇥", "its handoff started".
- **When the handoff is recorded** the session leaves the timeline at the next update,
  as before: "Left out" below.
- **The `/handoff` skill** in `.claude/skills/handoff/SKILL.md` and its template in
  `templates/skills/handoff/SKILL.md` gain the call as their new step 1, in the same
  words, and every step number the skill names elsewhere moves with it. The `/lead`
  skill's list of the portal's tools, in both places, gains `handing_off`.
- **The address's order** is the handoff's: the body is read first, then the sign of
  life. A second call answers the first time, and the tool's line is the same.
- **The page of pages and API** gains the address's line in `src/api/address-lines.ts`. A repository set up before it has the old skill until the setup guide is run
  there again: the portal works with either.
- **The sample's "held nothing since 20:12:15"** is no rule: the head's last words are
  what the page says today.

## What it cannot show

These follow from [capture](capture.md), as "What 'live' cannot show" in
[the pages](pages.md) does.

- **Whether a run is working at this moment.** A report comes after the work it tells
  of. A run in a long model request has a hollow dot and no lit cell until the report
  comes, and then one cell lights where it came.
- **A sub-agent's first seconds.** Its run begins with its first report.
- **A session that waits for the human** looks like one that thinks: a bar with no lit
  cell. Since AP-176 its question's band and the words in its lane's head tell the two
  apart.
- **What the pointer said** is gone at the next update, 5 seconds later at most.

## Left out

- **Sessions that ended.** A session that hands off or is found dead leaves the
  timeline at the next update. The panel Sessions has those found dead.
- **What no session did:** a push, and what an API caller did. The feed has them.
- **More than 30 minutes,** and a stretch of time that is not the last.
- **Tokens and money, as totals.** The cards of the sessions have them. Since
  2026-12-09 the [scope](../scope/scope.md), "The speedometer", puts on the timeline how
  fast the project spends now, in money and output tokens a minute.
  [The speedometer](speedometer.md) is its design, built with AP-256 and AP-257.

## The work items

Agreed on 2026-12-07: the human said to build the timeline into the portal as the sample
looks, and to show when a session waits for an answer. They are on the portal, in slice 19,
"You watch several sessions work side by side, on a timeline".

1. **AP-174, the portal answers the last minutes of the live sessions, step by step.** The
   `timeline` address, with its cost measured. You see nothing new on a page yet; it is
   what the panel is made from. Built on 2026-12-07.
2. **AP-175, the Activity page shows a timeline of the live sessions.** The panel, with its
   lanes, bars, cells, marks, switch and motion. You see several sessions side by side
   as they work, on the real page. The sample's program stays until the panel is live
   on the portal, so that the timeline is never gone from the human's sight: on
   2026-12-07 the human said not to remove the graph, and that the portal should need
   no program beside it. The panel is live once the portal is brought to the pushed
   code; a work item of its own removes the program then: AP-185, on 2026-12-08.
   The saved sample stays. Built on 2026-12-07, with each run's model and effort as text inside its
   lane and a switch that hides it.
3. **AP-176, the timeline shows when a session waits for your answer.** A mark where a question
   was asked and one where it was answered, and the time between as a band on the
   session's lane. You see at a glance which sessions wait for you. Its rules are in "A
   session that waits for an answer". It does not wait for the feed's lines of a
   question, as was first planned. Built on 2026-12-08.
