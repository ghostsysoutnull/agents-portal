# Design: the pages

Status: agreed on 2026-12-04. The sixth page, Activity, was added and agreed on
2026-12-05.

Part 5 of the design, and the last. It says which pages the first version has and what
each one shows. It does not say how they look; that is decided when building. It builds
on [the records](records.md), [capture](capture.md) and
[the API and MCP surface](api-and-mcp.md).

## Rules for every page

- **Pages only show.** Nothing is created or changed from a page.
- **Pages read from the REST API.** A page shows nothing that the API does not return.
- **As of loading.** A page shows the state at the moment it was loaded, and says when
  that was. Reloading refreshes it. The Activity page is the one exception: it updates
  itself.
- **Estimates are marked.** Money and the portal's overhead are estimates and are shown as
  such.
- **Missing data is not zero.** A stretch without telemetry reads "no data".
- **Every rate shows its count.** A number such as defects per item is shown next to the
  number of items behind it, so a human can see how thin the evidence is.
- **Everything links.** Each item, session and project named on a page links to its own
  page.

## The six pages

### 1. Projects

The list of projects. For each one:

- name;
- items by status: open, started, done;
- open defects;
- live sessions;
- when the last handoff was.

Archived projects are listed apart, below the others.

### 2. Project

Where one project stands. It is the briefing an agent gets, written out for a human.

| Section | What it shows |
| --- | --- |
| Now | Each live session: the item it holds, for how long, and its last sign of life. Sessions found dead since the last handoff. |
| Last handoff | Done, left and learned, and when. |
| Started | Items that were started and are not done, with kind and title. |
| Open | Open items in their order, with kind and title. |
| Recently done | The last items marked done. |
| Recent sessions | The last twenty sessions: how each ended, its cost and its working time. |
| Search | A text search over the project's items, notes and handoffs. |

Older sessions and handoffs have no list page of their own. They are reached through item
pages and through the API.

### 3. Quality

Cost, time and defects for one project, over one of three fixed periods: the last 7 days,
the last 30 days, or everything.

**Headline numbers**

- tokens, and estimated money;
- agent working time, and waiting;
- items done;
- defects found;
- share of time spent fixing defects;
- the portal's own share of tokens (estimate);
- tokens and time not assigned to any item;
- faults caught, the share caught, and rework, at least. Added on 2026-12-05, with
  [review findings](review-findings.md), which also adds the two sections "Faults
  caught" and "Finders" and puts the faults caught beside the defects in the trends.

**By kind of work, model and effort**

One row for each combination of kind (feature, defect, task), model and effort. An item
is listed under its main agent's model and effort. When sessions with different main
models worked on one item, it is listed under the model that spent the most tokens on it,
and is marked as mixed.

| Column | Meaning |
| --- | --- |
| Items done | How many items the row covers. |
| Tokens and money | Total, and average per item. |
| Working time | Total, and average per item. |
| Elapsed time | Average per item, from creation to done. |
| Defects caused | Defects whose cause is an item in this row. |
| Defects per item | Defects caused, over items done. |

**Sub-agents**

One row for each sub-agent type, model and effort: number of runs, tokens, estimated money
and working time. Defects are not counted against sub-agents here. An item's own page
shows the full mix.

**Defects**

One row for each defect: title, status, when it was found, its cause item or "unknown",
the model and effort of the cause, how long it lived, and how long it took to fix.

**Trends**

Three simple charts, one bar per week: tokens, time (working and waiting), and defects
found.

### 4. Item

Everything about one work item.

- title, kind, status and description;
- notes, oldest first;
- findings, oldest first: when, who found it, the text, and whose work it counts against
  or "rejected"; and the work item's rework, at least. Added on 2026-12-05, with
  [review findings](review-findings.md);
- claims: which session held it, and when;
- elapsed time, working time and waiting;
- cost, with the full mix: each run that worked on it, main agent or sub-agent, with its
  model, effort, tokens and time;
- for a defect: its cause item, and how long it lived;
- for any item: the defects it caused;
- history: the item's events.

### 5. Session

Everything about one session.

- which agent, when it started, and how it ended: handoff, found dead, or still live;
- runs: the main agent and each sub-agent, with model, effort, tokens and time;
- claims in order: which item was held, and when;
- the handoff;
- cost and time not assigned to any item;
- the portal's own share of the session's tokens (estimate);
- stretches with no data.

### 6. Activity

Agreed on 2026-12-05.

What is happening in one project now. It is reached from the Project page, and it is the
only page that updates itself.

| Section | What it shows |
| --- | --- |
| Sessions | Each live session: which agent, the item it holds and for how long, its last sign of life, and its tokens so far. Sessions found dead since the last handoff. |
| Runs | Under each live session, its runs: the main agent and each sub-agent. For each one: type, model and effort, when it started, whether it is still running or when it finished, when its last report came, its last tool run, and its tokens so far. |
| Feed | The last 50 things that happened, newest first, each with its time and its session. |

**What the feed lists**

- a session took the lead, handed off, was found dead, or came back;
- an item was created, claimed, released or finished, or got a note;
- a finding was recorded, rejected or withdrawn;
- a defect was filed, or its cause was recorded;
- a sub-agent started or finished.

Single model requests and tool runs are not listed, so that the feed stays readable. They
add up in the tokens and the last report of their run. A run's last tool run is shown as
the tool's name and how long ago it ended, such as "Bash, 12 s ago": the reports say
which tool ran and for how long, not what it did. Signs of life are not listed either.

**How it updates**

- **Every 5 seconds the page asks the API again.** Claude Code sends its reports about
  every 5 seconds, so asking more often would show nothing sooner.
- **It says when it last updated.** When the portal does not answer, it says so and keeps
  what it showed.
- **Nothing is pushed to the page.** The portal keeps no connection open.

**What "live" cannot show**

These follow from [capture](capture.md): the portal sees a session only by its calls and
its reports, and nothing watches it from outside.

- **A sub-agent's start shows late.** Its run begins with its first report, and that is
  sent when its first request to the model ends.
- **Whether a run is working at this moment is not known.** A report comes after the
  request or tool run it describes. The page shows when the last report came.
- **A sub-agent's item is its session's item.** A sub-agent claims nothing.
- **A sub-agent that never reports its end** reads as running until its session hands off
  or is found dead. It happens when a session is killed.
- **Without telemetry** the sessions and the feed still show what agents called. Runs
  read "no data".

**Settled while building**

Settled on 2026-12-05, with AP-32. The Activity page is the first page built, so the
first four hold for every page.

- **A page's address** is the REST address without `/api`: the Activity page is
  `/projects/{project}/activity`. It stands behind the same door as REST.
- **A page is made on the server,** from what its REST address answers, read inside the
  portal with no second trip over the network. Everything that comes from the record is
  escaped.
- **Times are clock times of the machine the portal runs on.** "Ago" and "for" are counted
  from the time of the answer.
- **An unknown project** gets a page that says so, with 404.
- **How the Activity page updates:** a few lines of script in the page ask the portal for
  the page again every 5 seconds and put its new content in place. So the page asks for
  the page, and the page is made from the API.
- **Tokens are one figure,** the sum of the four kinds, with the kinds beside it on
  demand.
- **A run's model and effort** come from its usage. A run that used several lists each.
- **A run with no report reads "no data".**
- **Links to items and sessions** come with the pages they point to, in slice 3.
