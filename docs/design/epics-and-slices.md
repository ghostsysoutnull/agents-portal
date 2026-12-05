# Design: epics and slices

Status: agreed on 2026-12-05. The three questions the human answered are at the end.

Part 8 of the design. It says how work items are grouped into epics and slices, how the
groups are recorded and where they are shown, for "Epics and slices" in the
[scope](../scope/scope.md). It builds on [the records](records.md),
[the session exchange](session-exchange.md), [the API and MCP surface](api-and-mcp.md),
[the pages](pages.md) and [the texts](texts.md), and adds to each of them.

## Why

This build was planned in four "slices". Two of them were layers: one captured cost and
time with nothing to see, and one was "the pages" for everything built before it. The
human stopped the second one because nothing showed on a page. The plan's test, "each
usable when done", held for the agent and not for the human, and the portal could not
show the difference because it knows only single work items.

## What they are

- **An epic groups work items by what the work is for,** such as "Cost and time". Its
  work items can be done in any order, and mixed with the work of other epics.
- **A slice groups work items by what a human can see or do when it is done,** such as
  "You open a work item and see what it cost". Slices have an order, since they are
  delivered one after another.
- **The two are apart.** A slice belongs to no epic, and its work items may be of several
  epics. An epic holds no epic.
- **A work item is in one epic at most, and in one slice at most.**
- **A slice is not done when its last work item is done.** It is done when an agent has
  checked, on the running thing, each thing it promised, and has recorded what it saw.

## What is kept about each

| What | An epic | A slice |
| --- | --- | --- |
| Number | Counted within the project, from 1: "epic 2". | The same: "slice 3". |
| Title | What the work is for. | What a human can see or do when it is done. |
| Description | What it is for, what the human gets, and its goals. | What the human gets, and what a human can see or do when it is done. |
| Place in the order | None. | Its place among the project's slices. |
| State | Read from its work items. | Read from its work items, until it is closed. |
| The close | None. | For a done slice: its closing note, when it was closed, and who closed it. |

- **The number is a name, not a place.** It is given when the epic or the slice is
  created and never changes, as a session's number does not. The order of the slices can
  change, so slice 3 may come before slice 2. A page always writes the title beside the
  number.

## The states

**Of a slice**

| State | When |
| --- | --- |
| Open | None of its work items was started. A slice with no work items is open. |
| Under way | One of its work items is started or done, and one is not done. |
| To be checked | It has work items, and every one of them is done. |
| Done | An agent checked it and closed it, with a closing note. |

**Of an epic** (question 3)

| State | When |
| --- | --- |
| Open | None of its work items was started. |
| Under way | One of its work items is started or done, and one is not done. |
| All done | It has work items, and every one of them is done. |

An epic is not closed. A new work item put into an epic that reads "all done" makes it
read "under way" again.

Archived work items count in neither.

## Checking and closing a slice

The human's word is not needed to close a slice. (Question 1.)

- **The agent checks the slice on the running thing.** The slice's description lists what
  a human can see or do when it is done. The agent goes through each entry as a human
  would: a page in a browser, a command and its answer. Passing tests are not that check.
- **Closing takes a closing note.** It says what was seen for each entry, and where the
  human can see it: an address, a command.
- **Only a slice that reads "to be checked" can be closed.** A work item that the slice
  turned out not to need is taken out of it first.
- **A slice to be checked holds nothing up.** Agents go on with the next slice.
- **When the check finds something wrong or missing,** it becomes work items in the
  slice: a defect for a fault in done work, with its cause, and a feature or a task for
  what is missing. The slice then reads "under way" again, with no further action.
- **The human looks when the human wants to.** The Slice page has the closing note and
  where to see each thing.
- **When the human finds a done slice is not there,** an agent reopens it and puts what
  is wrong or missing into it as work items. The reopening is recorded, so a slice shows
  how often it was closed too early.
- **A done slice takes no work item and gives none up,** until it is reopened. A defect
  found later in its work, with the slice still good, goes into another slice or into
  none, and still counts against the done slice under "defects caused".

## Which work items belong

- **Belonging is optional** (question 2). A work item may be in no slice, in no epic, or
  in neither. A defect filed in passing needs no group.
- **Work in no slice is shown as such,** in the briefing and on the Project page, with
  its count. Loose work is then seen and not hidden.
- **A work item is placed when it is created, or later.** Any work item can be placed or
  moved, a done one too: placing is a label, and reopens nothing.
- **Every placing is recorded,** with who did it.

## The order of open work

Today the open work items of a project have one order. With slices it is:

1. the slices that are not done, in their order, and inside each slice its open work
   items in the project's order of open work;
2. then the open work items in no slice, in that same order.

So one new thing is ordered, the slices. A new slice goes last. AP-26, the order of open
work, still sets the order of the work items, and it now decides inside a slice.

## How they are recorded

New kinds of event:

| Kind | Added when | Details |
| --- | --- | --- |
| `epic-created` | an epic is created | epic, title, description |
| `epic-edited` | its title or description changes | epic, and the new values that differ |
| `slice-created` | a slice is created | slice, title, description |
| `slice-edited` | its title or description changes | slice, and the new values that differ |
| `slices-ordered` | the order of the slices is set | the slices, in order |
| `slice-closed` | a slice is closed | slice, the closing note |
| `slice-reopened` | a done slice is reopened | slice |

Two kinds that exist gain details:

- **`item-created`** gains the epic and the slice, when the work item is created in one.
- **`item-edited`** gains the epic and the slice among the values that can differ. A
  value of none takes the work item out.

So where a work item belongs is learned as its title is: from its creation, then from
its edits. Archiving an epic or a slice comes with AP-27, archiving.

## The tools

The eight MCP tools stay eight.

| Tool | What it gains |
| --- | --- |
| `claim` | For a new work item: `epic` and `slice`, each optional. |
| `defect` | `epic` and `slice`, each optional. |
| `look_up` | An epic or a slice by its number: its title, state and description, its work items one line each with their status, and for a done slice its closing note. |
| `look_up`, `claim` | A work item's detail names its epic and its slice, each with its title. |
| `manage` | New actions: create an epic, create a slice, edit either, place a work item, set the order of the slices, close a slice, reopen a slice. |

- **Before it:** AP-25, the `manage` tool that lets agents correct the record. It is not
  built yet.
- **The `/lead` skill gains a few lines:** take work from the slice under way first;
  when the briefing says a slice is to be checked, check it on the running thing and
  close it; and a slice whose title names nothing a human can see or do is not a slice.

## The REST addresses

Reading:

| Address | What it returns |
| --- | --- |
| `GET /projects/{project}/epics` | The project's epics, each with its state and its counts. |
| `GET /projects/{project}/epics/{epic}` | One epic: detail, work items, figures and history. |
| `GET /projects/{project}/slices` | The project's slices in their order, each with its state and its counts. |
| `GET /projects/{project}/slices/{slice}` | One slice: detail, its closing note, work items, figures and history. |

Writing:

| Address | What it does |
| --- | --- |
| `POST /projects/{project}/epics` | Creates an epic. |
| `POST /projects/{project}/epics/{epic}/edit` | Changes its title or description. |
| `POST /projects/{project}/slices` | Creates a slice. |
| `POST /projects/{project}/slices/{slice}/edit` | Changes its title or description. |
| `POST /projects/{project}/slices/{slice}/close` | Closes it, with a closing note. |
| `POST /projects/{project}/slices/{slice}/reopen` | Reopens a done slice. |
| `POST /projects/{project}/slice-order` | Sets the order of the slices. |

Addresses that exist gain fields: creating a work item and editing one take `epic` and
`slice`; a work item's answer names both; the project's answer and the briefing carry
what the next two sections say.

## The briefing

It gains two things and stays about one page.

- **A line for each slice to be checked,** and one for the slice under way: the first
  slice in the order that is not done and not to be checked.
- **The open items are listed under their slice,** in the order above, with the work in
  no slice last. The first ten are still what is shown.

```
Slices to be checked:
- slice 2, You open a work item and see what it cost: all 8 work items done. Check it on the running thing, then close it.
Slice under way: slice 3, You read a project's cost, time and defects on one page. 1 of 5 work items done.
Open items:
Slice 3, You read a project's cost, time and defects on one page:
- AP-37 feature: The Quality page's figures for sub-agents and for defects
- AP-38 feature: The Quality page's figures for each week
In no slice:
- AP-30 task: Six places where slice 1's code could be simpler
- and 14 more
```

Epics are not in the briefing. A work item's detail names its epic.

## What an epic and a slice add up

Each figure is worked out from the work items that are in it now. A work item that is
moved takes its figures with it.

| Figure | How it is worked out |
| --- | --- |
| Work items by status | Counts of open, started and done. |
| Tokens and money | The sum over its work items. Money is an estimate, as everywhere. |
| Working time and waiting | The sum over its work items. |
| Elapsed time, of a slice | From the first claim on one of its work items to its close. |
| Defects caused | Defects whose cause is one of its work items, wherever the defect itself is placed, and how many of them are open. |
| Faults caught, and rework, at least | The sum over its work items' findings. |

- **Missing data is not zero.** When some of its work items read "no data", the figure
  says for how many: "no data for 2 of 7 work items".
- **Usage outside any claim** is in no epic and no slice.

## Where they are shown

The six pages become eight.

| Place | What it shows |
| --- | --- |
| Project page, a new section "Slices" | Each slice that is not done, in order: its number, title and state, and how many of its work items are done. Below them the done slices, with when each was closed. |
| Project page, a new section "Epics" | Each epic: its number, title and state, and how many of its work items are done. |
| Project page, "Started" and "Open" | Each work item names its slice. The open work is listed under its slice, in the order above, with the work in no slice last. |
| A new page, Slice | The slice's title, state and description. For a done slice, its closing note, when it was closed, and who closed it. Its work items, each with kind, status, epic, tokens, money and working time. Its figures. The defects it caused. Its history. |
| A new page, Epic | The epic's title, state and description. Its work items, each with kind, status, slice, tokens, money and working time. Its figures. The defects it caused. Its history. |
| Item page | The head names the work item's epic and slice, each linked. |
| Activity page | The feed lists an epic or a slice that was created or edited, a work item that was placed, the slices put in order, and a slice closed or reopened. |

The Quality page does not change.

## Their texts

They follow [the texts](texts.md), and add to it.

- **An epic's title** names what the work is for: "Cost and time".
- **A slice's title** names what a human can see or do, and starts with "You": "You open
  a work item and see what it cost". A title that cannot be written so names a layer,
  not a slice.
- **An epic's description:** the first line says what the work is for. Then `You get:`,
  `Goals:`, `Left out:`, `More:`. The first two are always there. `Goals:` says what is
  true when the purpose is met.
- **A slice's description:** the first line says what the human can do when it is done.
  Then `You get:`, `Done when:`, `Left out:`, `More:`. The first two are always there.
  `Done when:` is a list, and each entry is one thing a human can see or do on the
  running thing.
- **A slice's closing note:** the first line says what a human can do now. Then
  `Checked:`, `See it:`, `Left out:`, `More:`. The first two are always there.
  `Checked:` is a list with one entry for each entry of `Done when:`, saying what the
  agent saw. `See it:` says where the human sees it: an address, a command.

```
You open any work item and read what was done on it, what it cost and how long it took.

You get: the answer to "what happened to this work item" on one page. Today its notes, findings and cost are read only through the API.

Done when:
- A work item's page opens in a browser from its id.
- It shows the notes, the findings and the claims of a real work item of this build.
- Its tokens agree with Claude Code's own figures for the session that built it.

More: docs/design/pages.md, "4. Item".
```

## What this changes in the other parts

Each is written into its own doc with the work item that builds it:

- **Records:** the seven kinds of event, the two that gain details, the epic and the
  slice in "What the events describe", and "Order of open work".
- **Session exchange:** the briefing.
- **API and MCP surface:** the tools' new fields and actions, and the addresses.
- **Pages:** the Project, Item and Activity pages, and the two new pages.
- **Texts:** the titles, the descriptions, a slice's closing note, and the lines the
  tools and the `/lead` skill carry.
- **Build plan:** what it calls slices are mostly epics. It is put right when this is
  built, with this build's own work items grouped on the portal.

## Tried on this build's own work

The lead sorted this build's 49 work items on 2026-12-05, to see whether the rules hold
on real work. It is a test of the design, not the grouping itself: that is made on the
portal once this is built.

**As epics, by what the work is for.** Every work item finds one.

| Epic | Work items |
| --- | --- |
| Sessions and work | AP-1, AP-2, AP-3, AP-24, AP-25, AP-26, AP-27, AP-47 |
| Cost and time | AP-4 to AP-17, AP-39 |
| Quality | AP-20, AP-36, AP-37, AP-38, AP-42, AP-43, AP-44 |
| What the human sees | AP-18, AP-19, AP-21, AP-22, AP-23, AP-31, AP-32, AP-40 |
| Texts a human can read | AP-41, AP-46, AP-48 |
| Epics and slices | AP-49 |
| Setup by agents | AP-28, AP-29 |
| Running the portal | AP-30, AP-33, AP-34, AP-35, AP-45 |

**As slices, by what a human can see or do.**

| Slice | State | Work items |
| --- | --- | --- |
| You watch what the agents do now, on a page | Done | AP-4, AP-5, AP-31, AP-32 |
| You open a work item and see its notes, findings, cost and time | Done | AP-6, AP-10, AP-11, AP-12, AP-21, AP-36, AP-42, AP-43 |
| You see where a project stands on one page | Done | AP-19 |
| You read what each open work item is and what you get from it | Done | AP-41, AP-46 |
| You read the work as epics and slices | Under way | AP-49 |
| You watch a session live on a dashboard | Open | AP-40, AP-48 |
| You read a project's cost, time and defects on one page | Open | AP-9, AP-20, AP-37, AP-38, AP-44 |
| You choose a project from a list, and open any session | Open | AP-18, AP-22, AP-23 |
| You set what comes next, and agents find and correct things themselves | Open | AP-24, AP-25, AP-26, AP-27 |
| An agent sets up another repository by itself | Open | AP-28, AP-29 |
| In no slice | | AP-1, AP-2, AP-3, AP-7, AP-8, AP-13 to AP-17, AP-30, AP-33, AP-34, AP-35, AP-39, AP-45, AP-47 |

**What the trial shows**

- **13 of the 28 done work items are in no slice.** They showed the human nothing by
  themselves: the first sessions' record, the overhead, the `totals` address, the five
  tests of telemetry. Had the portal had slices, this would have been on the Project page
  before the human had to stop the build.
- **A slice crosses epics.** The second one has work items of three: Cost and time,
  Quality, and What the human sees. So a slice cannot belong to an epic.
- **One epic for each work item forces a choice, and it holds.** The Quality page is of
  Quality and not of What the human sees.
- **Belonging has to be optional.** A small defect or a clean-up of the code shows a
  human nothing and is still worth doing.
- **AP-49 is too large for one work item.** It is an epic, delivered in several slices.
  The build plan cuts it, after this design is agreed.

## Left out

- **Epics inside epics, and slices inside epics.** The scope has them as later.
- **A work item in two slices or in two epics.**
- **Figures by epic or by slice on the Quality page,** and on the `totals` address. The
  Slice page and the Epic page have their own.
- **Dates and forecasts** for a slice. The scope leaves them out altogether.
- **A check that a slice is a real one.** The portal cannot tell a slice that shows
  nothing. The title's rule, `Done when:` and the check before the close are what holds
  an agent to it.

## The questions

**Answered by the human on 2026-12-05**

1. **Does closing a slice need the human's words?** No. The lead proposed a close that
   carried what the human was shown and what the human said. The human refused it: the
   human must not be a bottleneck. An agent checks the slice on the running thing and
   closes it, and the human looks when the human wants to.

2. **Must a work item be in a slice?** No. The work in no slice is listed apart and
   counted, so that loose work is seen.
3. **Is an epic closed, as a slice is?** No. Its state is read from its work items, and
   it reads "all done" when they are.
