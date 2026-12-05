# Design: the pages

Status: agreed on 2026-12-04.

Part 5 of the design, and the last. It says which pages the first version has and what
each one shows. It does not say how they look; that is decided when building. It builds
on [the records](records.md), [capture](capture.md) and
[the API and MCP surface](api-and-mcp.md).

## Rules for every page

- **Pages only show.** Nothing is created or changed from a page.
- **Pages read from the REST API.** A page shows nothing that the API does not return.
- **As of loading.** A page shows the state at the moment it was loaded, and says when
  that was. Reloading refreshes it.
- **Estimates are marked.** Money and the portal's overhead are estimates and are shown as
  such.
- **Missing data is not zero.** A stretch without telemetry reads "no data".
- **Every rate shows its count.** A number such as defects per item is shown next to the
  number of items behind it, so a human can see how thin the evidence is.
- **Everything links.** Each item, session and project named on a page links to its own
  page.

## The five pages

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
- tokens and time not assigned to any item.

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