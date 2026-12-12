# Design part 24: the Activity page of all projects

Status: agreed on 2026-12-12, with AP-297. Nothing of it is built.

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
