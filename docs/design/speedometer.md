# The speedometer

Design part 19. Agreed on 2026-12-09, with AP-255. What `timeline` answers is built,
with AP-256, and the panel with AP-257. The [scope](../scope/scope.md), "The
speedometer", says what it is, and this doc says how it works. Its look was agreed on
2026-12-09 on a sample, with AP-247.

It is a part of [the timeline](timeline.md): it adds to what the `timeline` address
answers and to the panel "Timeline" of the Activity page. The words of that doc, such as
step, lane and window, mean here what they mean there.

The exact rules of each work item are written into this doc when the work item is
built, as in the timeline's design.

## The sample

- **Live, until 2026-12-09:** a small program beside the portal, on port 4290, drew the
  speedometer onto the portal's Activity page from the portal's own log. It was no
  service: the portal needs no program beside it. It stayed until the panel was live on
  the portal, so that the speedometer was never gone from the human's sight, as the
  timeline's sample did, and was removed with AP-258. Its last form is
  `git show fbce5ba:tools/activity-speedometer-sample.py`.
- **Saved:**
  [samples/activity-speedometer-look.html](samples/activity-speedometer-look.html), as
  it was when the human agreed it. Open it in a browser; nothing in it updates.
- **Its spacing, sizes and colours were the rules** the panel was built from. They were
  in the sample's styles, each under a name that starts with `sp-`, and are not written
  here. Since the panel is built, its own styles, `SPEEDOMETER_STYLES` in
  `src/pages/timeline-styles.ts`, are the look, under the same names.

**Where the portal differs from the sample**

- **The line "A sample, not the portal: …" goes.**
- **A figure of less than a cent that is not zero reads "under $0.01",** as money does
  on every page, and only a figure of nothing is muted. The sample rounded to the cent:
  it wrote "$0.00", muted, for less than half a cent, and "$0.01" from there.
- **A session with no model request at all reads "no data",** not "$0.00 a minute".
- **The trace goes on past the right edge,** so that the 5 seconds in which the lanes
  flow left open no gap there. The sample's trace stopped at the edge.
- **The texts under the pointer are the ones this doc writes.** Each says that its
  money is an estimate and how many model requests it counts. The sample's said the
  money and the output tokens, and a lane's began with its session.
- **A request made at the very start of a step counts from the next moment on,** so
  that its rise is drawn over its own cell. The sample counted it one moment sooner.
- **The row "spending" has the thin lines of the clock times through it,** as every
  other row of the panel has. The sample's row had none.
- **The places under the pointer on the trace meet edge to edge.** The sample's
  overlapped each other, and half of the one of now lay past the right edge.

**Two rules for every page, kept in a lighter form**

[The pages](pages.md), "Rules for every page", has both. The sample the human agreed
has them this way, and the design keeps it:

- **"Estimates are marked."** The panel says "estimate" in words beside the largest
  figure and in the legend's entry. A lane's figure and the row's figure at its right
  end say it under the pointer alone: they are the same money, in the same panel, and
  the word in each lane's head would crowd it.
- **"Every rate shows its count."** The count behind a figure is its number of model
  requests, and it is under the pointer alone. The rule is for a figure such as defects
  for each work item, where few items make the figure thin. Here every figure is of
  the same 60 seconds.

## What is new for the portal

- **The answer of `timeline` gains `spending`,** once for the project and once in each
  lane.
- **The panel "Timeline" shows it** in three places: beside its two switches, in a row
  of its own under the clock times, and in each lane's head. Its legend gains an entry.
- **Nothing else.** No new address, no new kind of event, no new tool, nothing an agent
  does, and nothing recorded. The answer of `activity` stays as it is, byte for byte,
  and so does every key that `timeline` answers today.

## How a figure is counted

- **A figure is of a moment,** and counts the model requests made in the 60 seconds
  before it: at the moment less 60 seconds or after it, and before the moment. A
  request made exactly at the moment is not counted, and one made exactly 60 seconds
  before it is.
- **The time a request was made is the `madeAt` of its report,** which is when the
  request ended: Claude Code makes the report then. It is not when the request began,
  and not when the report was recorded, some seconds later. Tried on 2026-12-09 on this
  build's log, on the 1,594 model requests that
  `GET /api/projects/AP/events?from=2026-12-09T23:30:00Z` listed three hours later: none
  was recorded more than 6.6 seconds after its `madeAt`, and none before it, the longest
  of them 186 seconds long.
- **It counts three things:** `costUsd`, the sum of the requests' estimated money;
  `outputTokens`, the sum of their output tokens; and `requests`, how many they are.
  As the 60 seconds are one minute, the sums are the money a minute and the output
  tokens a minute as they stand, with nothing divided.
- **The project's figure counts every model request the project's log holds in those
  seconds,** of the main agent and of the sub-agents, of live sessions and of sessions
  that handed off or were found dead since. A report that no session took is not
  recorded, as `src/record/reports.ts` sorts it and [capture](capture.md), "Which
  session a report belongs to", has it, so it is in no figure: each of those 1,594
  requests is recorded for a session.
- **A session's figure counts that session's requests alone,** its main agent's and its
  sub-agents'.
- **The moment "now" is `asOf`,** the clock's time of the answer. No request the log
  holds was made after it: on one machine a report is never recorded before it was made.
- **The sums are answered as they add up,** with no rounding, as `activity` answers the
  money of a run.

## What `timeline` answers

`GET /api/projects/{project}/timeline?minutes=5`, as before, with two additions.

**`spending`, after `stepSeconds` and before `sessions`**

- **`seconds`:** 60.
- **`now`:** the project's figure of `asOf`, as `costUsd`, `outputTokens` and
  `requests`. All three are 0 when no request was made in those seconds.
- **`trace`:** the project's figure at the start of each step of the window, oldest
  first, each as `at`, `costUsd`, `outputTokens` and `requests`. The window's steps are
  the timeline's: from the step that holds `from` to the step that holds `asOf`. So the
  first entry can be of a moment up to 5 seconds before `from`, and the last is of the
  start of the step that holds `asOf`. A moment whose figure counts no request has no
  entry, as a step with no report has none.

**`spending`, in each entry of `sessions`, after `questions`**

- **The session's figure of `asOf`,** as `costUsd`, `outputTokens` and `requests`, with
  0 for each when it made no request in those seconds.
- **A session with no model request at all has no `spending`:** none in any of its
  runs, since the session began, inside the window or before it. That is a session
  before its first model request, and every session of a machine where telemetry is
  off. Its money is not known, and is not 0.

**Reading it**

- **The requests are read in the pass over the log that reads the steps,** not in one
  more. That pass leaves out what was recorded before the window's first step. For
  `spending` it leaves out what was recorded more than 60 seconds before that step, so
  that the first entry of `trace` has its whole 60 seconds.
- **It keeps nothing new,** as the timeline keeps nothing.
- **What it may cost:** the limit of the timeline stands, 0.3 seconds or less on the
  record grown to 100,000 entries, for `timeline?minutes=30`, as the middle of five
  answers. The developer and the lead measure it again with `tools/time-answers.sh`
  before the commit, and the lead writes the figures here.
- **Built on 2026-12-09, with AP-256.** `seconds`, 60, is added by the address, as
  `stepSeconds` is; the record's answer has `now` and `trace`. The model requests are
  kept from 60 seconds before the first step, by the time they were recorded, and the
  steps of every run are read as before. Whether a session has made any model request
  at all is read from every event of the log, so a request recorded before the window
  counts for that alone.
- **Its cost grows with the count of requests and of moments, not with their
  product.** The requests kept are sorted once by the time they were made and walked
  together with the moments, and a moment adds up the requests of its own 60 seconds
  afresh, so that no sum drifts. The first build went through every request for each
  moment: a reviewer timed that part alone at 222 milliseconds with 10,000 requests in
  30 minutes, and the developer timed it at 14 to 17 after the change.
- **Measured on 2026-12-09,** with `tools/time-answers.sh` on a copy of this build's
  record grown to 100,000 entries, `timeline?minutes=30`, as the middle of five: 0.19
  and 0.20 seconds by the developer before that change, in runs in which `activity` took
  0.24 and 0.19, and 0.20 seconds by the lead after it, with the machine busy, in a run
  in which `activity` took 0.34.

## What the panel shows

Everything is counted from the `asOf` of `timeline`, as the rest of the panel is. With
no live session the panel has its one line, "No session is live.", and nothing of the
speedometer.

**Money and counts, as text**

- **Money** is written as on every page: dollars with two decimals, "under $0.01" for
  less than a cent that is not zero, and "$0.00" for nothing.
- **Output tokens and requests** are whole numbers with commas, such as "23,604". One
  request is "1 model request".
- **The panel says "estimate" in words in two places:** beside the largest figure, and
  in the legend's entry. Every other figure of the speedometer says it under the
  pointer.

**The largest figure,** at the right of the row with the two switches:

- **It reads** "Spending now $2.67 a minute (estimate) · 23,604 output tokens a minute",
  from `spending.now`, with the money as the panel's largest text and the output tokens
  smaller.
- **Under the pointer:** "The estimated money and the output tokens of the 7 model
  requests made in the last 60 seconds, by every session of the project and its
  sub-agents."
- **With one request** it says "of the 1 model request made", and with none "No model
  request was made in the last 60 seconds."
- **When nothing is known,** which is when `now.requests` is 0, `trace` is empty and no
  lane has `spending`, it reads "Spending now: no data", muted, with nothing under the
  pointer. The largest figure and the row decide it in one place of the code.
- **When something is known and nothing was spent in the last 60 seconds,** it reads
  "Spending now $0.00 a minute (estimate) · 0 output tokens a minute", not muted.

**The row "spending",** under the clock times and over the first lane:

- **Its label,** on the left, is "spending", and under it, smaller, "at most $2.98 a
  minute": the highest `costUsd` of `trace` and of `now`, written as money is, so also
  "at most under $0.01 a minute". The first entry of `trace` counts for it when it
  stands left of the edge too. The label has nothing under the pointer.
- **The trace** is a line through the money of each entry of `trace`, at its `at`, and
  of `now`, at the right edge, with the ground under the line filled faintly. A moment
  with no entry is at 0. It stands on the timeline's scale of time, flows left with the
  lanes, and has the thin lines of the clock times through it. The line has a point at
  the start of each step, from the step that holds `from`, which can stand left of the
  edge, to the last one before `asOf`, and then the point of `now`.
- **Its height runs from 0 to a top:** that highest `costUsd`, or $0.10 a minute when
  it is less, so that a quiet stretch does not draw as a busy one, and 8% more, for
  room above the line, as the sample's program draws it.
- **An entry of `trace` at `asOf` itself** is drawn once, as `now`.
- **Past the right edge it goes on level,** at the money of `now`, for 20 seconds, as a
  running run's bar does. That part has nothing under the pointer.
- **Under the pointer, a moment says,** joined by " · ": its clock time; "$0.45 a
  minute (estimate)"; "5,800 output tokens a minute"; and "7 model requests". A moment
  with no entry says it with "$0.00", "0 output tokens" and "0 model requests", and
  `now` says it with the clock time of `asOf`. A point's place under the pointer runs
  from halfway to the point before it to halfway to the point after it. The first
  one's begins half a step before it, and the one of `now` ends at the right edge.
- **On the right,** where a run's row says when it last reported, is the money of `now`
  again, as "$2.67 a min". Money of less than a cent reads "under $0.01" alone there,
  without "a min": with it the words ran past the panel's right edge, as the tester of
  AP-257 saw. Under the pointer it says what the largest figure says.
- **When nothing is known,** as above, the row has its label without the second line, no
  trace and no line at 0, so that nothing suggests $0, and "no data", muted, on the
  right.
- **When something is known and nothing was spent in view,** the trace lies at 0 and
  the label reads "at most $0.00 a minute". The figure on the right is never muted.

**A lane's head** gains the session's figure as its last part, at the right end: after
"held for 44 min", after "? waits for your answer, for 43 s" when the session holds
nothing, and alone at the right when it has neither.

- **It reads** "$1.02 a minute", from the lane's `spending`.
- **A figure of nothing,** "$0.00 a minute", is muted.
- **A lane with no `spending`** reads "no data", muted, and under the pointer "No model
  request of this session is recorded yet."
- **Under the pointer:** "$1.02 a minute (estimate) · 2,300 output tokens a minute · 3
  model requests, in the last 60 seconds".

**The legend** gains one entry, as its first: a small piece of the trace, and
"spending: the estimated money of the model requests of the 60 seconds before, as money
a minute".

**The page's address** takes nothing new. The two switches stay as they are, and the
speedometer is shown with every choice of them.

## What it cannot show

These follow from [capture](capture.md), as the timeline's own do.

- **What a request costs while it is under way.** Its money comes with its report, at
  its end.
- **A rise is not the cost of its moment.** A rise begins in the step in which a
  request's report was made, which is the step whose cell is lit in the run's row, and
  the request stays in the figures for 60 seconds from there. A request of 3 minutes
  shows as one rise at its end, not as 3 minutes of spending.
- **The newest seconds.** A report is recorded up to about 7 seconds after it was made,
  so `now` can miss the newest requests, and the right end of the trace rises at the
  next update.
- **Why a stretch is at 0.** A minute in which nothing was spent, one in which telemetry
  was off, and one in which the portal was down all draw as 0: the log holds no report
  of any of them.
- **The lanes' figures can add up to less than the largest figure:** a session that
  ended in the last 60 seconds still counts in the project's figure and has no lane.
- **What the human pays.** The money is Claude Code's own estimate, and on a subscription
  it is not the bill.

## Left out

- **A limit on the spending, and a warning when it is passed.** The scope has them under
  "Later".
- **A trace for each session.** A lane has its figure of now, and its runs' cells are
  brighter with more output.
- **The spending of a stretch before the window,** and of a session that ended, as a
  figure of its own. The pages of a session and of a work item have what each spent in
  all.
- **The other kinds of token.** The scope says why: the sum of all four would show how
  much the sessions hold in mind.

## The work items

They were created on the portal with this design's agreement.

1. **AP-256, the portal answers how fast the project spends.** Built on 2026-12-09. `timeline` gains `spending`, for
   the project and in each lane, with its rules and its measured cost. It shows the human
   nothing by itself: it is what the panel is made from, and what a caller of the API
   reads. [The API](api-and-mcp.md) says so in its row of `timeline`, and the
   timeline's design, "The answer", names the new key and points here.
2. **AP-257, the timeline shows how fast the project spends now.** Built on 2026-12-09. The panel gains the largest
   figure, the row "spending" and each lane's figure, as the sample has them and as
   "What the panel shows" says. The human sees it on the Activity page.
   [The pages](pages.md) and the timeline's design say what the panel shows since then.
3. **AP-258, the speedometer's sample program is removed.** Done on 2026-12-09, once the
   portal was brought to the pushed code and showed the speedometer on its own page.
   The saved sample stays.
