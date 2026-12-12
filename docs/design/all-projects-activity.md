# Design part 24: the Activity page of all projects

Status: agreed on 2026-12-12, with AP-297. Built so far, on 2026-12-12: the address
with `projects` and `spending`, and the page with its head and its panel "Timeline", with
AP-298. AP-299 builds the panel "Waiting for you", AP-300 the panels "Work" and "Feed",
and AP-301 the link in every page's row of links.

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
  `questions`, with `project`, the project's key, and with the `item` its session holds,
  when it holds one.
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
  question's number and first line, under them the work item the session holds, and for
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
