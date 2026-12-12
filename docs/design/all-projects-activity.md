# Design part 24: the Activity page of all projects

Status: agreed on 2026-12-12, with AP-297. Built so far, on 2026-12-12: the address
with `projects` and `spending`, and the page with its head and its panel "Timeline", with
AP-298; `questions`, the panel "Waiting for you" and answering a question on the page,
with AP-299; `work`, `feed` and the panels "Work" and "Feed", with AP-300; the link in
every page's row of links, with AP-301. All of it is built.

It follows the [scope](../scope/scope.md), "What is happening now in all projects". The
look is in the sample the human agreed on 2026-12-12,
[samples/all-projects-activity-look.html](samples/all-projects-activity-look.html): its
spacing, sizes and colours are not repeated here.

It is made of what a project's Activity page has: [the pages](pages.md), "6. Activity",
[the timeline](timeline.md), [the speedometer](speedometer.md) and
[the human and the context](human-and-context.md). The words of those docs, such as
lane, step, window and feed, mean here what they mean there. A rule of theirs holds here
unless this doc says otherwise.

The exact rules of each work item are written into this doc when the work item is
built, as in the timeline's design.

## What it gives

One page, "Activity of all projects", that shows what is happening now in every project
and updates itself. From top to bottom:

| Panel | What it shows |
| --- | --- |
| Waiting for you | Each question of a live session, of any project, that waits for its answer. |
| Timeline | A lane for each live session, the lanes of a project together under its name, and how fast all projects and each project spend now. |
| Work | Each work item that a session holds, of any project. |
| Feed | The last 20 things that happened in any project. |

## What is new for the portal

- **One address,** `GET /activity`, and **one page,** at `/activity`.
- **A colour for each project,** which the portal gives.
- **One link more in every page's row of links,** and two lines more on the page of
  pages and API.
- **Nothing in the record, and nothing for the agents:** no kind of event, no tool, no
  word in a skill, and no setting on the machine.

## The sample

- **Saved:** [samples/all-projects-activity-look.html](samples/all-projects-activity-look.html),
  as it was when the human agreed it. Open it in a browser; nothing in it updates.
- **It was drawn from the real Activity pages** of Agents Portal and Island City, as
  they stood on 2026-12-12 at 09:21:18, with 10 minutes in view.
- **What it adds to the styles of the Activity page** is at the end of its styles, under
  the line "Only what the page of all projects adds".

**Where the portal differs from the sample**

- **Question 330 waits in the sample.** It was answered when the two pages were saved:
  the sample shows it as it stood a moment before, so that the panel "Waiting for you"
  has a row.
- **"Question 330" opens the question,** as a question's words do in a lane's head of
  the Activity page, and the human can answer it there. In the sample it leads nowhere.
- **The trace has its texts under the pointer,** as the speedometer's trace has: the
  sample's has none.
- **Money is written as on every page:** a figure of less than a cent that is not zero
  reads "under $0.01", and a session with no model request reads "no data".
- **Both projects of the sample have a live session.** "The page" below says what a
  project with none reads.

## A project's colour

- **The portal gives it.** The human chooses nothing, and nothing is recorded.
- **Six colours, in a fixed order,** are in the sample's styles as `--proj-1` to
  `--proj-6`. The project created first has the first, the second the second, and the
  seventh the first again.
- **A project keeps its colour.** Its place counts every project created before it, an
  archived one too, so archiving a project changes no other project's colour.
- **Where it is shown:** only on this page. The other pages are of one project, or list
  the projects one under the other.

## The `activity` address of all projects

`GET /api/activity?minutes=5`

- **`minutes`** is as on `timeline`: exactly one of `2`, `5`, `10` and `30`, 2 when
  left out, and any other value is refused with 400.
- **Reading it adds no event,** and is nobody's sign of life.
- **With no project it answers as below, with empty lists** and a spending of nothing.

**The answer**

- **`asOf`, `minutes`, `from` and `stepSeconds`:** as on `timeline`. Every project is
  read at the same `asOf`, so all lanes stand on one scale of time.
- **`spending`:** `seconds`, `now` and `trace`, as on `timeline`. Each figure is the sum
  of the projects' own figures: `now` of their `now`, and each step of `trace` of
  their steps at the same time.
- **`projects`:** every project that is not archived, in the order they were created.
  Each has:
  - `key` and `name`;
  - `colour`: a number from 1 to 6, as "A project's colour" above counts it;
  - `spending`: the `now` of the project's `timeline`;
  - `sessions`: as the project's `timeline` answers them, each with all it has there.
    A project with no live session has an empty list.
- **`questions`:** the questions that wait, of the live sessions of every project, the
  one that waits longest first. Each is as the project's `activity` gives it in its
  `questions`, with `project`, the project's key. A project's `activity` gives a
  question the id of the work item its session held when it asked, and that work item's
  title as it is now.
- **`work`:** the work items that a session holds: the entries of each project's
  `activity` in `work.started` that are held, each with `project`. They stand in the
  order of `projects`, and inside a project as they do there.
- **`feed`:** the 20 newest lines of the feeds of all projects, newest first. Each is as
  the project's `activity` gives it, with `project`. Of two lines of the same instant,
  the line of the project created first comes first.

## The page

- **Its address is `/activity`,** the REST address without `/api`. It takes `minutes`
  and `models`, as a project's Activity page does.
- **It is a page of no project,** and a wide page. Its heading is "Activity of all
  projects", and so is its title in the browser's tab.
- **It updates as a project's Activity page does:** every 5 seconds, with the line that
  says when it last updated, and the line for a portal that does not answer. The lanes
  and the trace move as they do there.
- **It has no Telegram switch.** That is of one project, and stays on its Activity page.
- **A project's name leads to its Activity page,** with this page's `minutes` and
  `models`. It is written in the project's colour, after the project's key on a patch of
  that colour.

**The panel "Waiting for you"**

- **A row for each of `questions`:** the project, the session with its name, the
  question's number and first line, under them the work item the session held when it
  asked, and for
  how long and since when it waits.
- **Beside the heading:** "1 question", or "3 questions".
- **With none,** the panel stays, without its amber, and reads one muted line: "No
  session waits for you."

**The panel "Timeline"**

- **Beside the heading:** "2 sessions live in 2 projects, 2 sub-agents running". The
  projects counted are the ones with a live session.
- **The largest figure is of all projects,** after the words "All projects spend now",
  and the trace under the times is theirs too.
- **A block for each of `projects`,** in their order: a bar with the project's name, how
  many of its sessions are live, and its own spending now, then its lanes. A lane is the
  lane of the project's Activity page, whole.
- **A project with no live session** has its bar, with "no live session" in place of the
  count, muted, and no lane. Its spending is still shown: a session that ended in the
  last 60 seconds counts in it.
- **With no project,** the panel reads "No project yet.", as the Projects page does.

**The panel "Work"**

- **A row for each of `work`,** as the Activity page's panel "Work" writes a held work
  item, with the project before it.
- **Beside the heading:** "2 held, in 2 projects".
- **With none:** "No work item is held.", muted.
- **Not in it:** the started work items that no session holds, the work items finished
  today, and how many are open. A project's Activity page has them.

**The panel "Feed"**

- **A line for each of `feed`,** as the Activity page's feed writes it, with the project
  after the time. The stripe at a line's left edge keeps its meaning, the kind of thing
  that happened: the project is told by its patch and by the tint behind the line.
- **Beside the heading:** "the last 20 things, of all projects".

## The page with its timeline, exactly (AP-298)

The rules of AP-298, one page shows the live sessions of every project on a timeline,
written on 2026-12-12, when it was built. Where they say more than the sections above,
they hold.

**The record**

- **`Timeline.getOf` takes a time,** as its third argument: `asOf` is that time, `from`
  is that time less the minutes, and the steps and the spending are counted from them.
  Which sessions are live, and their runs, stay as the record has them at the clock's
  time: the address gives the time it has just read from the clock. Left out, the time
  is the clock's, as today (`src/record/timeline.ts`, `getOf`, which reads `this.#log.now()`).
  The lead's failing test is in `test/record/timeline.test.ts`: "a timeline asked for at
  a given time is as of that time, not the clock's".
- **Nothing else of the record changes.** No event is added, and no reading keeps more.

**The address**

- **`GET /api/activity` reads the clock once,** and reads every project's timeline as of
  that time, so every project has the same `asOf`, the same `from` and the same steps.
- **Of the answer, this work item builds** `asOf`, `minutes`, `from`, `stepSeconds`,
  `spending` and `projects`. `questions`, `work` and `feed` are no keys of the answer
  until AP-299, the sessions that wait for you, and AP-300, the held work and one feed,
  build them.
- **`projects` is every project,** in the order `projects.getAll()` gives them, which is
  the order they were created (`src/api/standings-address.ts` reads them so). No project
  can be archived yet: AP-98, a project can be archived and brought back, is not built.
- **A project's `colour`** is 1 for the first project of that list, 2 for the second, up
  to 6, and 1 again for the seventh.
- **A project's `sessions`** are what `GET /api/projects/{project}/timeline` answers in
  its `sessions` at the same time, key for key (`src/api/timeline-address.ts`).
- **A project's `spending`** is the `now` of its timeline's `spending`: `costUsd`,
  `outputTokens` and `requests`. It is no key of a project of whose spending nothing is
  known, as `spending` is no key of a session with no model request: nothing is known
  when the project's `now.requests` is 0, its trace is empty and none of its sessions
  has `spending`, which is what `isSpendingKnown` asks of one project
  (`src/spending-known.ts`, which the page's largest figure asks too).
- **The answer's `spending`:** `seconds` as on `timeline`. In `now`, each of `costUsd`,
  `outputTokens` and `requests` is the sum of the projects' own. A project's `trace` has
  a moment only where a model request counts (`src/record/spending-reading.ts`,
  `#traceOf`), so the answer's `trace` has a moment for each `at` that the trace of any
  project has, oldest first, and in it each of the three is the sum over the projects
  that have that moment. With no project, `now` has 0 for each and `trace` is empty.
- **`minutes`** is checked as on `timeline`, by the same check. Any other value is
  refused with 400.
- **Reading it adds no event, and is nobody's sign of life,** whatever its address
  holds: a session's number says which session only inside one project, and the signs
  of life of reads are taken only under `/projects/{project}/` (`src/api/app.ts`).
- **What it costs:** one read of the timeline for each project, as its Activity page
  asks for every 5 seconds today. The lead measures the answer on a copy of the real
  record before the commit, with 30 minutes: it is to take no longer than the
  timelines of its projects take together. Measured on 2026-12-12 on a copy of the real
  record, with two projects and four live sessions, three times each: 0.24 to 0.41
  seconds, against 0.23 to 0.39 and 0.01 to 0.03 for the two projects' own timelines.

**The page**

- **`/activity` reads `GET /api/activity`,** inside the portal, as every page reads its
  address. A `minutes` that is no window is the default window, 2, and no refusal, and
  `models` is read as on a project's Activity page (`src/pages/pages.ts`,
  `serveActivity`, and `timelineChoiceOf`).
- **The head:** the row of links of a page of no project, with no link marked, until
  AP-301, every page links to the Activity page of all projects, adds the page's own
  link. Then the heading, "Activity of all projects", the line that says when the page
  last updated, and the line for a portal that does not answer, as on a project's
  Activity page. It has no line of Telegram.
- **It updates itself** by the script of a project's Activity page, at the same interval
  and with the same limit (`src/pages/self-update.ts`).
- **The switches** for the window and for the models lead to `/activity` with
  `minutes`, and with `models=hidden` when the models are hidden, as a project's
  switches write their own address.
- **A project's bar:** the project's key on a patch of its colour, its name, how many of
  its sessions are live, and its spending. The key and the name are one link, to the
  project's Activity page with this page's window and models, written as that page's
  switches write them.
- **How many are live:** "1 session live", "3 sessions live", and with none "no live
  session", muted.
- **The bar's spending** is written as a lane's own figure is, from the project's
  `spending`: "$0.05 a minute", muted when it is nothing, "under $0.01 a minute" for
  less than a cent, with the lane's text under the pointer, the count of model requests
  included. A project with no `spending` reads "no data", muted, as a lane does, with
  "No model request of this project is in view." under the pointer.
- **A lane** is made by the code that makes a lane of a project's Activity page, with
  the lane's project for its links.
- **A question that waits, in a lane's head:** the words "? waits for your answer, for
  5 min" are plain words here, and open nothing, until AP-299, the sessions that wait
  for you, brings the question's dialog to this page. The band and the marks of the
  question are as on a project's page.
- **Beside the heading "Timeline":** "2 sessions live in 2 projects, 2 sub-agents
  running". Each of the three words is in the singular for 1: "1 session live in 1
  project, 1 sub-agent running". The projects counted are those with a live session.
  With projects and no live session in any: "no session live".
- **With projects and no live session in any,** the panel still has its switches, the
  spending, the times, the trace and each project's bar. A project's own panel has one
  line there, "No session is live.", and nothing of the speedometer: this page differs,
  because a session that ended in the last 60 seconds still counts in the spending.
- **With no project,** the panel's body is one line, "No project yet.", muted, and
  beside the heading stands nothing.
- **The largest figure** is written as on a project's page, with "All projects spend
  now" in place of "Spending now". Its text under the pointer, and that of the figure at
  the right of the row "spending", say "by every session of every project and its
  sub-agents" where a project's say "by every session of the project and its
  sub-agents". The trace's texts under the pointer are a project's, word for word.
- **When nothing of the spending is known,** it reads "All projects spend now: no
  data", muted, as a project's reads "Spending now: no data". Nothing is known when no
  project has a request in the last 60 seconds or a moment in its trace, and no live
  session of any project has made a model request at all (`src/spending-known.ts`,
  `isSpendingKnown`, the one rule for a project and for all projects).
- **The legend** is the timeline's own, under the last project's block. It is shown
  only when the page has a lane.
- **The styles** are those at the end of the sample's styles, under "Only what the page
  of all projects adds", less the ones of the panels this work item does not build.
- **The panels "Waiting for you", "Work" and "Feed" are not on the page** until AP-299
  and AP-300 build them.

**The page of pages and API**

- **Among the pages,** after "Projects": the name "Activity of all projects", the
  address `/activity`, and the line "What is happening now in every project: a
  timeline of the live sessions, each project's together, and how fast they spend."
- **Among the addresses,** in the group "Projects", after `GET /api/standings`:
  `GET /api/activity`, with the line "The last minutes of the live sessions of every
  project, and how fast all projects and each project spend now." It needs nothing in
  its address, so the page links it.

## The panel "Waiting for you", exactly (AP-299)

The rules of AP-299, the Activity page of all projects shows which sessions wait for
you, written on 2026-12-12, when it was built. Where they say more than the sections
above, they hold.

**The address**

- **`questions` is a key of the answer of `GET /api/activity`,** always, after
  `projects`. With no question that waits it is an empty list.
- **Each entry** is an entry of the `questions` of its project's
  `GET /api/projects/{project}/activity`, key for key, with `project`, the project's
  key, as its first key. So it has every key the project's entry has, `state` among
  them, which is always `open`, and `item`, `itemTitle` and `sessionName` only when the
  project's entry has them (`src/api/activity-address.ts`, which reads them with
  `waitingQuestionsOf` and gives each its session's name).
- **`item` is the work item the session held when it asked,** not the one it holds now:
  a session that asks on AP-1, finishes it and claims AP-2 has a question on AP-1.
  `itemTitle` is that work item's title as it is now.
- **The questions are read in the same answer as the timelines,** at the clock's time,
  which the address has just read for `asOf`.
- **Which questions:** every question whose state is open, of every project. A question
  of a session that handed off or was found dead is closed by then, so each is of a
  live session.
- **The order:** by `askedAt`, the oldest first. Of two asked at the same instant, the
  one of the project created first comes first, and inside one project the lower number.
- **Nothing is recorded,** and no other address changes.

**The panel**

- **It is the page's first panel,** above "Timeline".
- **A row for each of `questions`,** with four cells, headed "Project", "Session",
  "Question" and "Waits":
  - the project: its key on a patch of its colour and its name, one link to the
    project's Activity page, as on the project's bar of the timeline;
  - the session, written with its name as every page writes a session, linked to its
    page;
  - "Question 330" as the words that open the question, then " · " and the first line
    of the question's text, as the timeline's band writes a question's first line
    (`src/pages/timeline-pointer-text.ts`, `firstLineOf`). The words that open it are
    the button every opener of a question is (`src/pages/question-opener.ts`), in the
    blue of a link and underlined, as the sample has "Question 330", where the opener
    in a lane's head is amber. Under them, when the question has an
    `item`: "on", the work item's id linked to its page, a comma and its title, muted,
    and the id alone when it has no `itemTitle`;
  - "for 5 min", in the amber of a question that waits, counted from `askedAt` to the
    answer's `asOf`, and under it "since 09:16:10", muted, the time of day of `askedAt`,
    with the date before it when that was not today, as the pages write a time.
- **Beside the heading:** "1 question", or "3 questions".
- **With none,** the panel has no table and reads one muted line, "No session waits for
  you.", stands nothing beside its heading, and has neither the amber border nor the
  amber heading.
- **With no project,** the panel is shown in the same way, above "No project yet.".

**Opening and answering a question**

- **The page has the dialog of a project's Activity page,** and its script. A question
  is opened there and answered there, as on a project's page.
- **A question is found by its project and its number,** since two projects each have a
  question 5. The words that open one carry both, as attributes, and each entry of the
  page's data of the waiting questions carries its project too.
- **An answer goes to the question's own project:** to
  `/api/projects/{project}/questions/{number}/answer-on-page` of the project the
  question is of. On a project's page the dialog has one address for all its questions
  (`src/pages/question-dialog.ts`, `data-questions-address`); here each question has
  its own.
- **The dialog names the project:** the line beside "Question 330", which reads "· "
  and then the session on a project's page, reads "· ", the project's name, " · " and
  then the session here. The dialog's other lines are a project's, word for word.
- **In a lane's head, the words of a question that waits open it,** as on a project's
  page: AP-298 wrote them as plain words until this work item.
- **A project's own Activity page reads and works as before,** whichever way the
  dialog's script is changed for this page.
- **Two at once:** a question answered at the terminal, on Telegram or on another page
  while its dialog is open here reads as it does on a project's page. A click on an
  option then gets 200 with `recorded` false from the answer's address, and the dialog
  says that the click came too late and which answer counts
  (`src/api/question-addresses.ts`, `#answerOnPage`, and `outcomeOf` in
  `src/pages/question-dialog-script.ts`). The words that open a question which the
  page's newest data no longer holds read "Question 330 is no longer open.". This page
  adds no rule to either.

**The styles** are those of the sample for this panel: `.waits`, `.panel.waiting`, and
`td.proj` with its band of the project's colour.

## The panels "Work" and "Feed", exactly (AP-300)

The rules of AP-300, the Activity page of all projects shows the held work and one feed,
written on 2026-12-12, when it was built. Where they say more than the sections above,
they hold.

**The address**

- **`work` and `feed` are keys of the answer of `GET /api/activity`,** always, after
  `questions`, in that order. Each is an empty list when it has nothing.
- **`work`:** each entry of `work.started` of a project's
  `GET /api/projects/{project}/activity` that has `heldBy`, key for key, with `project`,
  the project's key, as its first key (`src/api/activity-work.ts`, `feedAndWorkOf`). The
  entries stand in the order of `projects`, and inside a project in the order they have
  there, which is by the number of the session that holds each, lowest first.
- **A started work item that no session holds is in no entry,** nor are the work items
  finished today or the count of the open ones.
- **`feed`:** the 20 newest entries of the feeds of all projects, newest first. Each is
  an entry of the `feed` of its project's `activity`, key for key, with `project` as its
  first key. A project's `activity` gives its 50 newest (`src/record/activity-feed.ts`,
  `FEED_LENGTH`), so the 20 newest of all are among them.
- **Of two entries of the same instant,** the one of the project created first comes
  first, and two of one project keep the order they have in that project's feed.
- **With fewer than 20 entries in all,** `feed` has them all.
- **They are read in the same answer as the timelines and the questions,** after the
  clock is read for `asOf`. A project's waiting questions are read once, for `questions`
  and for the question a held work item's session waits on, so the two never disagree.
- **Nothing is recorded,** and no other address changes.
- **What it costs:** for each project, the read of its feed and its work that its own
  Activity page asks for every 5 seconds today, which goes through the whole log. The
  lead measures the answer on a copy of the real record before the commit, with 30
  minutes: it is to take no longer than the `activity` and the `timeline` of its
  projects take together. Measured on 2026-12-12 on a copy of the real record, with two
  projects and four live sessions, three times each: 0.57 to 1.09 seconds, against 0.65
  to 0.94 for the two projects' `activity` and `timeline` added up, while the test suite
  ran on the same machine.

**The panel "Work"**

- **It stands under "Timeline".** It is always there.
- **A row for each of `work`,** in the answer's order, headed "Project", "Work item",
  "Held by", "At work on it now" and "Last thing that happened".
- **The project** is written as in a row of "Waiting for you": its key on a patch of its
  colour and its name, one link to the project's Activity page, with the band of its
  colour at the cell's left edge.
- **The other four cells** are the cells of a work item under way on its project's
  Activity page as the page writes them today, word for word, with every link into the
  work item's own project. [The pages](pages.md), "The section "Work"", has them; its
  line on "Held by" is older than the link a session has there now
  (`src/pages/under-way-table.ts`, `sessionLink`).
- **"At work on it now"** lists the runs with no `finishedAt` of the session whose
  number is the entry's `heldBy`, among the `sessions` of the entry's project in this
  same answer, in the order of that session's `runs` there. A timeline keeps every run
  that has not finished (`src/record/timeline.ts`), so none is missing. With no such
  run it reads "none", muted, as on a project's page.
- **A session that waits,** under "for 14 min" in "Held by": the words "waits for you
  for 3 min" open its question, as on a project's page, and carry the project, as every
  opener of this page does.
- **Beside the heading:** "2 held, in 2 projects". The projects counted are those with a
  held work item. For 1 each word is in the singular: "1 held, in 1 project".
- **With none,** the heading is "Work" alone, and in place of the table stands one line,
  "No work item is held.", muted.

**The panel "Feed"**

- **It stands under "Work",** the page's last panel.
- **A line for each of `feed`,** in the answer's order, headed "Time", "Project", "Who"
  and "What happened".
- **"Time", "Who" and "What happened"** are the cells of a line of the feed of its
  project's Activity page, word for word, with every link into the entry's own project.
  The stripe at the line's left edge keeps its colour, the kind of thing that happened.
- **The project** stands after the time: its key on a patch of its colour and its name,
  one link to the project's Activity page, with this page's window and models, as every
  link to a project's Activity page on this page has. The line has a faint tint of the project's
  colour behind it, as in the sample.
- **Beside the heading:** "the last 20 things, of all projects", with the count of the
  lines the panel has: "the last 7 things, of all projects", and for one "the last
  thing, of all projects".
- **With none,** the heading is "Feed" alone, and the panel reads "Nothing has happened
  yet.", muted, as on a project's page.

**The styles** are those of the sample for these two panels: `td.proj` in a table that
is not the feed, and the tint of a line of the feed.

## The row of links, and the page of pages and API

- **Every page's row of links gains "Activity of all projects",** as its second link,
  after "All projects" and before the thin upright line of a page of a project. It
  leads to `/activity`, with nothing after a `?`.
- **On this page it is marked, and is no link.** The rest of the row is that of a page
  of no project.
- **The page of pages and API gains two lines:** one for the page, and one for
  `GET /api/activity`, in the group "Projects".

## What it cannot show

What a project's timeline cannot show, this page cannot either: whether a run is working
at this moment, and what a request costs while it is under way.
[The timeline](timeline.md) and [the speedometer](speedometer.md) say why.

## Left out

- **Each run with its tokens and its money, and the sessions found dead.** A project's
  Activity page has them.
- **A choice of which projects are shown.** With a few projects all of them fit.
- **Groups of projects.** The scope has them under "Later".
- **A project's colour on the other pages, and a colour the human chooses.**
- **A message on Telegram for anything on this page.** Telegram tells of each project
  as it does today.

## The work items

In this order. The first ends in the page with its timeline, so the human sees it at
work before the rest is built.

1. **The page with its timeline.** `GET /activity` with `projects` and `spending`, the
   page at `/activity` with its head and the panel "Timeline", the projects' colours,
   and the two lines on the page of pages and API.
2. **The panel "Waiting for you",** with `questions`.
3. **The panels "Work" and "Feed",** with `work` and `feed`.
4. **The link in every page's row of links.**
