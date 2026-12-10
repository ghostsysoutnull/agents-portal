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
  change, so slice 3 may come before slice 2. A page writes the title beside the number
  where slices or epics are listed, in a heading, in the head of a page and in a row
  that has the room for it, and under the pointer of its link in the other rows and in
  a sentence about something else. Narrowed on
  2026-12-05 by the human, and built with AP-60: "A slice and an epic named in a
  sentence (AP-60, AP-84)" has the rule.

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

Archived work items count in neither. Built on 2026-12-06, with AP-27: an epic and a
slice work out their state and their counts from the work items that are not archived,
and list those alone. [The API](api-and-mcp.md), "Archiving a work item".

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
- **Archiving against a done slice is not settled.** Since AP-27 an archived work item
  leaves its slice's list and comes back to it, and a done slice cannot be made yet. The
  work item that builds the closing says what archiving does to a done slice.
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

Since AP-26 was built, on 2026-12-06: what an order sets is the order of the work items
alone, one list in which a slice has no part. The two steps above are how a reader lays
that list out. The Project page does so. The briefing does not yet: until "The briefing"
below is built, it shows the first ten of the one list.
[The API](api-and-mcp.md), "The order of open work", has the rules.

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

Where a work item belongs has a kind of its own. Settled on 2026-12-05, with AP-51: the
first plan was to put the slice into `item-created` and `item-edited`. One kind for the
one fact follows [the records](records.md), an event then never holds a value that means
"none", and a slice's history is the events that name it.

| Kind | Added when | Details |
| --- | --- | --- |
| `item-placed` | a work item is placed in a slice, moved to another, or taken out | item; slice, the one it is placed in, absent when it is taken out; from, the one it was in, absent when it was in none |

A placing in an epic has a kind of its own too. Settled on 2026-12-05, with AP-79:
`item-placed` holds a slice's number or none, so the one kind for both would need a
value that says which of the two an absent number means.

| Kind | Added when | Details |
| --- | --- | --- |
| `item-placed-in-epic` | a work item is placed in an epic, moved to another, or taken out | item; epic, the one it is placed in, absent when it is taken out; from, the one it was in, absent when it was in none |

Archiving an epic or a slice has four kinds, settled on 2026-12-08 with AP-99:
"Archiving an epic or a slice (AP-99)" below has the rules.

| Kind | Added when | Details |
| --- | --- | --- |
| `slice-archived` | a slice is archived | slice |
| `slice-restored` | an archived slice is brought back | slice |
| `epic-archived` | an epic is archived | epic |
| `epic-restored` | an archived epic is brought back | epic |

## The tools

The eight MCP tools stay eight. Since AP-123 and AP-115 they are eleven: `retrospective`, `ask` and `answered` joined them. Since AP-25 all eleven are built: `manage` was the one that was not.

| Tool | What it gains |
| --- | --- |
| `claim` | For a new work item: `epic` and `slice`, each optional. |
| `defect` | `epic` and `slice`, each optional. |
| `look_up` | An epic or a slice by its number: its title, state and description, its work items one line each with their status, and for a done slice its closing note. |
| `look_up`, `claim` | A work item's detail names its epic and its slice, each with its title. |
| `manage` | New actions: create an epic, create a slice, edit either, place a work item, set the order of the slices, close a slice, reopen a slice. |

- **Before it:** AP-25, the `manage` tool that lets agents correct the record. It was
  built on 2026-12-07, with eight actions for work items and none for slices or epics
  yet.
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
| `POST /projects/{project}/slices/{slice}/archive` | Archives it. Added on 2026-12-08, with AP-99. |
| `POST /projects/{project}/slices/{slice}/restore` | Brings it back. Added with AP-99. |
| `POST /projects/{project}/epics/{epic}/archive` | Archives it. Added with AP-99. |
| `POST /projects/{project}/epics/{epic}/restore` | Brings it back. Added with AP-99. |
| `POST /projects/{project}/slice-order` | Sets the order of the slices. |
| `POST /projects/{project}/items/{item}/place` | Places a work item in a slice or in an epic, moves it, or takes it out. |

Addresses that exist gain fields: creating a work item takes `epic` and `slice`; a work item's answer names both; the project's answer and the briefing carry
what the next two sections say.

## The briefing

It gains two things and stays about one page. Neither was built on 2026-12-06: since
AP-26, the order of open work, the briefing's open items are one list in the order of
the work items, and name no slice.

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
| Activity page | The feed lists an epic or a slice that was created or edited, a work item that was placed, the slices put in order, and a slice closed or reopened. Since AP-102, a line about a work item, other than a placing, says after its sentence which slice and which epic the work item is in now, and so does the line of the work item a live session holds. Since AP-40, the section "Work" names under each work item its slice and its epic, each with its number and its title: [the pages](pages.md), "The section 'Work'". |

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

- **Records:** the kinds of event, the epic and the slice in "What the events describe",
  and "Order of open work".
- **Session exchange:** the briefing.
- **API and MCP surface:** the tools' new fields and actions, and the addresses.
- **Pages:** the Project, Item and Activity pages, and the two new pages.
- **Texts:** the titles, the descriptions, a slice's closing note, and the lines the
  tools and the `/lead` skill carry.
- **Build plan:** what it calls slices are mostly epics. It is put right when this is
  built, with this build's own work items grouped on the portal.

## The rules in full

Settled by the lead for the build, and checked by a reviewer before any code. Each block
is written with the work item that builds it.

### Slices in the record (AP-50)

Settled on 2026-12-05. AP-50 gives a slice a number, a title, a description and a place
in the order. A slice's work items and its state come with AP-51.

**A slice**

- **Its number** is counted within its project, from 1, in the order the slices were
  created. It never changes, and no number is used twice.
- **Its title** is text of at least one character with no line break, as a work item's
  title is. **Its description** is any text, the empty one included. Nothing is trimmed.
- **The portal checks no more of a text's shape.** That a title starts with "You", and
  the parts of a description, are guidance, as for every text.

**Creating a slice:** `POST /projects/{project}/slices`

- **It takes** `title` and `description`, both needed, and `session` if there is one.
- **It adds `slice-created`:** the slice's number as `slice`, the title and the
  description.
- **The new slice is last in the order.**
- **It is answered** with the status that creating a work item has, and `slice`:
  `number`, `title` and `description`.

**Editing a slice:** `POST /projects/{project}/slices/{slice}/edit`

- **The body names what changes:** `title`, `description` or both, and at least one of
  them. What it does not name stays as it is.
- **The event holds only what differs.** `slice-edited` has the slice's number and, of
  the two, the values that differ from the ones the slice has now. A value differs when
  it is not exactly the text the slice has.
- **An edit in which nothing differs adds no event.** It is answered as any other edit,
  and is not a refusal. With a session named it is still that session's sign of life.
- **It is answered** with `slice`: `number`, `title` and `description`.

**Setting the order:** `POST /projects/{project}/slice-order`

- **It takes** `slices`, the numbers of the project's slices in the order wanted, and
  `session` if there is one.
- **The list names every slice of the project exactly once,** and since AP-99 every
  slice that is not archived. A list that leaves a slice
  out, names one twice, or names a number the project has no slice of is refused with
  400. An order given in part would leave the place of the other slices to a rule nobody
  reads.
- **The refusal's line names every number that does not fit,** of all three sorts at
  once: "The order must name every slice of the project once. Left out: 2, 3. Named
  twice: 1. Not a slice: 4." A sort with no number is left out of the line, and the
  numbers of a sort are in rising order, each once. A number that is not a slice is
  under "Not a slice" alone, however often it is named.
- **It adds `slices-ordered`:** the numbers, in the order given, as `slices`.
- **An order that is the one the slices have now adds no event,** and is answered as any
  other. With a session named it is still that session's sign of life.
- **Until an order is set, the slices are in the order of their numbers.** A slice
  created after an order was set goes last, and since AP-99 so does a slice brought
  back.
- **A project with no slices takes the empty list,** which changes nothing.
- **It is answered** with `slices`, the project's slices in their order.

**Reading**

- **`GET /projects/{project}/slices`** answers `slices`: every slice of the project, in
  their order. Each is `number`, `title` and `description`.
- **`GET /projects/{project}/slices/{slice}`** answers `slice`: `number`, `title`,
  `description`, and `history`.
- **A slice's history is its own events,** oldest first: `slice-created` and
  `slice-edited`, in the shape a work item's history has. `slices-ordered` names every
  slice, so it is in no slice's history. It is in the feed.
- **The answer of a write has no `history`.**

**What is refused, and when**

- **A project that does not exist** is refused with 404, as in every address.
- **`{slice}` that is not a whole number from 1,** or that the project has no slice of,
  is refused with 404, after the sign of life, as a finding's number is.
- **In the record, the project is looked for first.** A slice of a project that does not
  exist is an unknown project, and a number the project has no slice of is an unknown
  slice.
- **A body that does not fit** is refused with 400 before the sign of life, as every
  malformed write is: a title that is empty or has a line break, a title or a
  description that is missing at a creation, an edit that names neither of the two, and
  `slices` that is not a list of whole numbers from 1.
- **A list of numbers that does not name every slice once** is the record's rule: it is
  refused with 400 after the sign of life, as a section that is too long is.
- **`session` is taken or left,** as for an edit of a work item: with it the session is
  recorded as who did it and the call is its sign of life, without it an API caller is.
  A session the project does not have is refused with 404, and one that has ended with
  409, as there.

**In the feed**

- **The `activity` feed gains three kinds of entry:** `slice-created` and `slice-edited`,
  each with `slice`, the number, and `slices-ordered`. Each has `session` if one did it.
- **A `slice-edited` entry has `changed`:** of `title` and `description`, the names of
  what the event holds, in that order.
- **Their sentences on the Activity page:** "created slice 3", "changed the title of
  slice 3", "changed the description of slice 3", "changed the title and the description
  of slice 3", and "put the slices in order".
- **A slice is not linked** until the Slice page exists, with AP-52.

**What AP-50 leaves as it is:** the briefing, a project's answer, a work item's answer,
the Project page and the MCP tools.

### A work item in a slice, and a slice's state (AP-51)

Settled on 2026-12-05. A work item is in one slice of its own project, or in none. A new
work item is in none, unless it is created in one.

**Placing a work item:** `POST /projects/{project}/items/{item}/place`

- **It takes** `slice`, which is needed: a whole number from 1, or `null` to take the
  work item out of its slice. And `session` if there is one. Changed on 2026-12-05,
  with AP-79: it takes one of `slice` and `epic`, as "A work item in an epic, and an
  epic's state (AP-79)" says.
- **It adds `item-placed`:** `item`; `slice`, the slice the work item is placed in, absent
  when it is taken out; and `from`, the slice it was in, absent when it was in none.
- **A placing in which nothing changes adds no event:** into the slice the work item is
  in, or out of a slice when it is in none. It is answered as any other, and is not a
  refusal. With a session named it is still that session's sign of life.
- **Any work item can be placed,** of any status, a done one included, and one that
  another session holds. A placing changes no status, no claim, no note and no text.
- **It is answered** with 200 and `item`, the work item as an edit answers it.

**Creating a work item in a slice:** `POST /projects/{project}/items`

- **It takes `slice` too,** a whole number from 1, or it is left out. `null` does not fit
  there.
- **It adds `item-created`, then `item-placed`,** and then `item-claimed` when the call
  claims, together: all of them, or none. `item-created` holds no slice.

**In answers**

- **A work item has `slice`,** the slice's number, wherever an answer holds a whole work
  item, with its description and its status. A work item in no slice has no `slice`. The
  items of the briefing and of a project's lists, which are `id`, `kind` and `title`,
  stay as they are.
- **`GET /projects/{project}/items/{item}`** also has `slice` beside `item`: `number` and
  `title`. It is absent for a work item in no slice.
- **A slice has `state` and `counts`** wherever an answer holds a slice: in `slices`, in
  `slice`, and in the answers of the writes. `state` is `open`, `under-way` or
  `to-be-checked`. `counts` is `open`, `started` and `done`, the numbers of its work
  items of each status.
- **`GET /projects/{project}/slices/{slice}`** also has `items` beside `slice`: its work
  items, in the order of their numbers, each as a work item is in a list.
- **A slice's history gains the placings that name it,** as `slice` or as `from`.
- **A work item's history gains its placings.**

**A slice's state**

- **`open`:** none of its work items was started. A slice with no work items is open.
- **`under-way`:** one of its work items is started or done, and one is not done.
- **`to-be-checked`:** it has work items, and every one of them is done.
- **It is read from the work items the slice has now.** A work item that was moved or
  taken out counts where it is now.

**What is refused, and when**

- **A body that does not fit** is refused with 400 before the sign of life: at a
  placing, `slice` that is missing or is neither a whole number from 1 nor `null`; at a
  creation, `slice` that is not a whole number from 1, `null` included. Changed on
  2026-12-05, with AP-79: a placing with no `slice` fits when it names `epic`.
- **A work item that does not exist** is refused with 404, as in every address of a work
  item, and before the slice is looked for.
- **A slice the work item's project does not have** is refused with 404, after the sign
  of life. Nothing is recorded: at a creation no work item is created and none is
  claimed.
- **`session` is taken or left,** as for an edit of a work item. A session the project
  does not have is refused with 404, and one that has ended with 409.
- **The session is judged before the slice.** A creation that claims, by a session that
  has ended and in a slice the project does not have, is refused with 409.

**In the feed**

- **The `activity` feed gains `item-placed`,** with `item`, `slice` when the work item was
  placed in one, `from` when it was in one, and `session` if one did it.
- **Its sentences on the Activity page:** "placed AP-7 in slice 3", "moved AP-7 from
  slice 2 to slice 3" and "took AP-7 out of slice 2". The work item is linked, as
  everywhere in the feed. The slices are not, until the Slice page exists.
- **In the history on a work item's own page** the work item is named "it": "placed it
  in slice 3", "moved it from slice 2 to slice 3" and "took it out of slice 2".
- **A work item created in a slice has two entries,** its creation and its placing.

**What AP-51 leaves as it is:** the briefing, the Project page and the MCP tools, whose
texts do not name the slice yet. A project's answer changes only where it holds a whole
work item, which gains `slice` as everywhere.

**Left for the close of a slice:** a done slice will refuse a placing into it and out of
it. Until a slice can be closed, any work item can be placed.

### The pages that show slices (AP-52)

Settled on 2026-12-05. The rules of the Item page and the Project page in
[the pages](pages.md) hold here too: who, a length of time, the line that says when the
page was loaded, and a section with nothing in it saying so in one line.

**What the answers gain**

- **`GET /projects/{project}`** gains `slices`: the project's slices in their order, each
  with `number`, `title`, `state` and `counts`, and no description.
- **Each item of its `startedItems`, `openItems` and `recentlyDone`** gains `slice`, the
  number, when the work item is in one. Their order does not change.
- **`GET /projects/{project}/slices/{slice}`** gains `asOf`, as a work item's answer has.
  Since AP-80 it has `epics` too.
- **The briefing's answer and the MCP tools stay as they are.**

**In words, on every page**

- **A slice is named "slice 3",** and is a link to its page wherever a page names it:
  in a row, in a heading and in every sentence. The one exception is the slice a Slice
  page is about, which is not linked on its own page.
- **Its state reads** "open", "under way" or "to be checked".
- **How far it is reads** "2 of 5 work items done", and "no work items" for a slice that
  has none. A slice with one work item reads "0 of 1 work item done" or "1 of 1 work
  item done".

**The Slice page**

- **Its address** is `/projects/{project}/slices/{slice}`, made from
  `GET /projects/{project}/slices/{slice}` alone. A slice the project does not have, or a
  `{slice}` that is not a whole number from 1, gets a page that says so, with 404. An
  unknown project is answered as on the other pages.
- **The head** is, as the Item page's was until AP-73: the link to the Project page first, then
  "Slice 3" and the title, then the line that says when the page was loaded, then the
  state and how far it is, then the description with its line breaks kept. An empty
  description reads "No description."
- **The tab's title** is "Slice 3" and the slice's title, as the Item page's is the id
  and the title.
- **The page of a slice the project does not have** reads "Project AP has no slice 9.",
  and links to the Project page, as the page of an unknown work item does.
- **The sections, in this order:** the head, Work items, History. Each is always there.
- **Work items:** one row for each, in the order of their numbers: the id, linked to its
  Item page, the kind, the title and the status. With none: "No work items." Since
  AP-80 a row names the work item's epic too.
- **History:** one line for each event of `history`, oldest first: the time, who, and a
  sentence. The slice the page is about is "it", or is left out:
  - "created the slice";
  - "changed the title", "changed the description", "changed the title and the
    description";
  - "placed AP-7 in it", for a work item that was in no slice before;
  - "moved AP-7 into it from slice 2";
  - "moved AP-7 out of it to slice 4";
  - "took AP-7 out of it".
- **In those sentences** the work item links to its Item page and the other slice to its
  Slice page.

**The Project page**

- **The sections, in this order:** Now, Last handoff, Slices, Started, Open, Recently
  done, Recent sessions. Since AP-80, Epics comes after Slices. Since AP-96, Search
  comes first, before Now.
- **Slices:** one row for each slice, in their order: "slice 3" linked, the title, the
  state and how far it is. With none: "No slices."
- **Started and Recently done:** a work item in a slice has ", in slice 3" at the end of
  its row, after what the row has today, with "slice 3" linked. A work item in no slice
  has nothing added.
- **Open, in a project that has slices:** the open work is listed in groups. First one
  group for each slice that has open work items, in the slices' order, under the heading
  "Slice 3:" and the title, with "slice 3" linked. Then the open work items in no slice,
  under the heading "In no slice: 4 work items", or "In no slice: 1 work item". Inside a
  group the work items keep the order of `openItems`. A slice with no open work item has
  no group, and "In no slice" is left out when every open work item is in a slice.
- **With no open work item,** the section says so in the one line it has today, whether
  the project has slices or not.
- **Open, in a project with no slices,** is the one list it is today, with no heading.
- **The head's counts** stay as they are.

**The Item page**

- **The head gains one line,** after the kind and the status: "In slice 3:" and the
  slice's title, with "slice 3" linked. A work item in no slice reads "In no slice."
  Changed on 2026-12-05, with AP-73: the slice is named in the first line of the head,
  after the project. [The pages](pages.md), "The Item page at a glance", has it.

**The Activity page**

- **Every slice named in the feed is a link now,** in every sentence that names one:
  those of a creation, of each edit, and of each placing, both slices of a move included.
  So are the slices in the history on a work item's page.
- **"Put the slices in order"** names no slice and has no link.

**The line the portal prints when it starts** names the new page's address. Since
AP-246 it names no page: [the API design](api-and-mcp.md), "Where the portal listens".

### Epics in the record (AP-78)

Settled on 2026-12-05. AP-78 gives an epic a number, a title and a description. An epic's
work items and its state come with AP-79, a work item placed in an epic. Where a rule
says "as for a slice", the rule of "Slices in the record (AP-50)" holds with "epic" in
place of "slice", in the body, in the answer and in the event.

**An epic**

- **Its number** is counted within its project, from 1, in the order the epics were
  created. It never changes, and no number is used twice. Epics and slices are counted
  apart: a project can have an epic 1 and a slice 1.
- **Its title** is text of at least one character with no line break. **Its
  description** is any text, the empty one included. Nothing is trimmed.
- **The portal checks no more of a text's shape.** Two epics of a project can have the
  same title.
- **Epics have no order of their own.** They are read in the order of their numbers,
  everywhere.

**Creating an epic:** `POST /projects/{project}/epics`

- **It takes** `title` and `description`, both needed, and `session` if there is one.
- **It adds `epic-created`:** the epic's number as `epic`, the title and the description.
- **It is answered** with 200 and `epic`: `number`, `title` and `description`.

**Editing an epic:** `POST /projects/{project}/epics/{epic}/edit`

- **The body names what changes:** `title`, `description` or both, and at least one of
  them. What it does not name stays as it is.
- **The event holds only what differs.** `epic-edited` has the epic's number as `epic`
  and, of the two, the values that differ from the ones the epic has now. A value
  differs when it is not exactly the text the epic has.
- **An edit in which nothing differs adds no `epic-edited`.** It is answered as any other
  edit, and is not a refusal. With a session named it is still that session's sign of
  life, which is an event of its own.
- **It is answered** with 200 and `epic`: `number`, `title` and `description`, as the
  epic is after the edit.

**Reading**

- **`GET /projects/{project}/epics`** answers 200 and `epics`: every epic of the project,
  in the order of their numbers. Each is `number`, `title` and `description`. A project
  with no epics answers the empty list. Since AP-79 each has `state` and `counts` too.
- **`GET /projects/{project}/epics/{epic}`** answers 200 and `epic`: `number`, `title`,
  `description`, and `history`. The answer holds `epic` and nothing beside it. The time
  of the answer, `asOf`, comes with AP-80, the Epic page, as a slice's came with its
  page. Since AP-79 the answer has `items` beside `epic`, and since AP-80 `slices`.
- **An epic's history is its own events,** oldest first: `epic-created` and
  `epic-edited`, in the shape a work item's history has, each with who did it and when. Since
  AP-79 it has the placings that name the epic too.
- **The answer of a write has no `history`.**

**What is refused, and when**

- **A project that does not exist** is refused with 404, as in every address.
- **`{epic}` that is not a whole number from 1,** or that the project has no epic of, is
  refused with 404, after the sign of life, as for a slice. A number that another
  project has an epic of, and this one has not, is such a number.
- **In the record, the project is looked for first.** An epic of a project that does not
  exist is an unknown project, and a number the project has no epic of is an unknown
  epic.
- **An unknown epic's line** is "Project AP has no epic 4: list the project's epics for
  their numbers.", as an unknown slice's is.
- **A body that does not fit** is refused with 400 before the sign of life: a title that
  is not text, is empty or has a line break, a description that is not text, a title or
  a description that is missing at a creation, an edit that names neither of the two,
  and a `session` that is not a whole number from 1.
- **`session` is taken or left,** as for a slice: with it the session is recorded as who
  did it and the call is its sign of life, without it an API caller is. A session the
  project does not have is refused with 404, and one that has ended with 409.
- **A refusal adds no event** but those of the sign of life that came before it.

**In the feed**

- **The `activity` feed gains two kinds of entry:** `epic-created` and `epic-edited`,
  each with `epic`, the number, and `session` if a session did it.
- **An `epic-edited` entry has `changed`:** of `title` and `description`, the names of
  what the event holds, in that order.
- **Their sentences on the Activity page:** "created epic 2", "changed the title of epic
  2", "changed the description of epic 2" and "changed the title and the description of
  epic 2".
- **Their mark on the Activity page** is the one a slice created or edited has.
- **An epic is not linked** until the Epic page exists, with AP-80.

**What AP-78 leaves as it is:** the briefing, a project's answer, a work item's answer,
every answer about slices, the Project, Item and Slice pages, and the MCP tools. A work
item's answer and a slice's work items change with AP-79, which gives a work item its
epic.

### A work item in an epic, and an epic's state (AP-79)

Settled on 2026-12-05. A work item is in one epic of its own project, or in none. A new
work item is in none, unless it is created in one. Its epic and its slice are apart: a
work item can be in both, in one of them or in neither, and a placing in one leaves the
other as it is.

**How it is recorded**

- **A placing in an epic has a kind of its own, `item-placed-in-epic`:** `item`; `epic`,
  the epic the work item is placed in, absent when it is taken out; and `from`, the epic
  it was in, absent when it was in none.
- **`item-placed` stays the placing in a slice,** as it is. One kind for both would need
  a value that says which of the two an absent number means.

**Placing a work item:** `POST /projects/{project}/items/{item}/place`

- **It takes one of `slice` and `epic`, and not both.** Each is a whole number from 1,
  or `null` to take the work item out. One that is `null` is named too, so a body with
  `slice` as `null` and `epic` as 2 names both. And `session` if there is one. A work
  item is placed in a slice and in an epic by two calls.
- **With `slice`,** it does what it did before AP-79, and the work item's epic stays.
- **With `epic`,** it adds `item-placed-in-epic`, and the work item's slice stays.
- **A placing in which nothing changes adds no `item-placed-in-epic`:** into the epic the
  work item is in, or out of its epic when it is in none. It is answered as any other,
  and is not a refusal. With a session named it is still that session's sign of life.
- **Any work item can be placed,** of any status, a done one included, and one that
  another session holds. A placing changes no status, no claim, no note and no text.
- **It is answered** with 200 and `item`, the work item as an edit answers it.

**Creating a work item in an epic:** `POST /projects/{project}/items`

- **It takes `epic` too,** a whole number from 1, or it is left out. `null` does not fit
  there. It can name `slice`, `epic`, both or neither.
- **It adds `item-created`, then `item-placed` when a slice is named, then
  `item-placed-in-epic` when an epic is named, then `item-claimed` when the call
  claims,** together: all of them, or none. `item-created` holds no epic.

**In answers**

- **A work item has `epic`,** the epic's number, wherever an answer holds a whole work
  item, with its description and its status: beside its `slice`, when it has both. A
  work item in no epic has no `epic`. The items of the briefing and of a project's
  lists stay as they are.
- **`GET /projects/{project}/items/{item}`** also has `epic` beside `item`: `number` and
  `title`. It is absent for a work item in no epic.
- **An epic has `state` and `counts`** wherever an answer holds an epic: in `epics`, in
  `epic`, and in the answers of the two writes about epics. `state` is `open`,
  `under-way` or `all-done`. `counts` is `open`, `started` and `done`, the numbers of its
  work items of each status.
- **`GET /projects/{project}/epics/{epic}`** also has `items` beside `epic`: its work
  items, in the order of their numbers, each a whole work item, as
  `GET /projects/{project}/items` answers it, with its `slice` when it is in one.
- **An epic's history gains the placings that name it,** as `epic` or as `from`. A
  placing in a slice of the same number is not one of them.
- **A work item's history gains its placings in epics,** among its other events, in the
  order they happened.

**An epic's state**

- **`open`:** none of its work items was started. An epic with no work items is open.
- **`under-way`:** one of its work items is started or done, and one is not done. An
  epic whose one work item is started is under way.
- **`all-done`:** it has work items, and every one of them is done.
- **It is read from the work items the epic has now.** A work item that was moved or
  taken out counts where it is now. An epic that reads all done reads under way again
  when it gets a work item that is not done, and open again when its last work item is
  taken out.

**What is refused, and when**

- **A body that does not fit** is refused with 400 before the sign of life: at a
  placing, a body that names both `slice` and `epic`, or neither, and an `epic` that is
  neither a whole number from 1 nor `null`; at a creation, an `epic` that is not a whole
  number from 1, `null` included. The refusal of a placing that names both, or neither,
  has in its line "a placing names one of slice and epic, and not both".
- **A work item that does not exist** is refused with 404, as in every address of a work
  item, and before the epic is looked for.
- **An epic the work item's project does not have** is refused with 404, after the sign
  of life, with an unknown epic's line. Nothing is recorded but the events of that sign
  of life: at a creation no work item is created, none is placed in the slice the call
  names, and none is claimed.
- **At a creation that names a slice and an epic the project has neither of,** the slice
  is refused, since it is looked for first.
- **`session` is taken or left,** as for an edit of a work item. A session the project
  does not have is refused with 404, and one that has ended with 409.
- **The session is judged before the epic.** A creation that claims, by a session that
  has ended and in an epic the project does not have, is refused with 409.

**In the feed**

- **The `activity` feed gains `item-placed-in-epic`,** with `item`, `epic` when the work
  item was placed in one, `from` when it was in one, and `session` if one did it. Its
  entry has no `slice`.
- **Its sentences on the Activity page:** "placed AP-7 in epic 2", "moved AP-7 from epic
  1 to epic 2" and "took AP-7 out of epic 1". The work item is linked, as everywhere in
  the feed. The epics are not, until the Epic page exists, with AP-80.
- **In the history on a work item's own page** the work item is named "it": "placed it
  in epic 2", "moved it from epic 1 to epic 2" and "took it out of epic 1".
- **Its mark on the Activity page** is the one a placing in a slice has, and the feed
  groups its line as it groups that of a placing in a slice. Since AP-93, the feed's
  lines name their work item, the feed groups no lines.
- **A work item created in an epic has two entries,** its creation and its placing, and
  one created in a slice and an epic has three.

**What AP-79 leaves as it is:** the briefing, the Project page, the Item page's head,
the Slice page and the MCP tools, whose texts do not name the epic yet. A project's
answer changes only where it holds a whole work item, which gains `epic` as everywhere.
The slice's history on the Slice page has no line for a placing in an epic.

### The pages that show epics (AP-80)

Settled on 2026-12-05. The rules of "The pages that show slices (AP-52)" and of "The
look" in [the pages](pages.md) hold here too: who, a length of time, the line that says
when the page was loaded, the marks, and a section with nothing in it saying so in one
line.

**What the answers gain**

- **`GET /projects/{project}`** gains `epics`: the project's epics in the order of their
  numbers, each with `number`, `title`, `state` and `counts`, and no description. A
  project with no epics has the empty list.
- **Its `startedItems`, `openItems` and `recentlyDone` stay as they are.** They name no
  epic.
- **`GET /projects/{project}/epics/{epic}`** gains `asOf`, as a slice's answer has, and
  `slices`: the slices that its work items are in, in the slices' order, each with
  `number` and `title`, and each once. With none it is the empty list.
- **`GET /projects/{project}/slices/{slice}`** gains `epics`: the epics that its work
  items are in, in the order of their numbers, each with `number` and `title`, and each
  once. With none it is the empty list.
- **These two lists are there for one thing:** the title under the pointer of a link in
  the table's column, Slice on the Epic page and Epic on the Slice page. A page shows
  them nowhere else.
- **The briefing's answer and the MCP tools stay as they are.**

**In words, on every page**

- **An epic is named "epic 2",** and is a link to its page wherever a page names it: in
  a row, in a heading and in every sentence. The one exception is the epic an Epic page
  is about, which is not linked on its own page.
- **In a row of a table, the link has the epic's title** as the text shown under the
  pointer, as a slice's link has. Since AP-102, the place of a work item on the Activity
  page is written as a row names it, with the title, for the slice and for the epic
  alike: after a sentence of the feed, and in the line of what a live session holds.
  Since AP-60, the slice or the epic that a sentence of the feed or of a history itself
  names, such as "placed AP-7 in epic 2", has its title under the pointer too: "A slice
  and an epic named in a sentence (AP-60, AP-84)" below.
- **Its state reads** "open", "under way" or "all done". As a mark, open is grey, under
  way blue and all done green.
- **How far it is reads** as for a slice: "2 of 5 work items done", "1 of 1 work item
  done", and "no work items".

**The Epic page**

- **Its address** is `/projects/{project}/epics/{epic}`, made from
  `GET /projects/{project}/epics/{epic}` alone. An epic the project does not have, or an
  `{epic}` that is not a whole number from 1, gets a page that says so, with 404. An
  unknown project is answered as on the other pages. The page does not update itself,
  as the Slice page does not.
- **The head** is as the Slice page's: the link to the Project page first, then "Epic 2"
  and the title, then the line that says when the page was loaded, then the state as a
  mark and how far it is, then the description, shown as the Slice page shows a slice's.
  An empty description reads "No description."
- **The tab's title** is "Epic 2" and the epic's title, as the Slice page's is "Slice 3"
  and the slice's title.
- **The page of an epic the project does not have** reads "Project AP has no epic 9.",
  and links to the Project page, as the page of an unknown slice does. The number is
  written as the address has it, escaped as every text on a page is.
- **The sections, in this order:** the head, Work items, History. Each is always there.
- **Work items** is a table, one row for each, in the order of their numbers: Work item,
  Kind, Title, Status, Slice. Work item is the id, linked to its Item page. Kind and
  Status are marks. Slice is "slice 3", linked, with the slice's title under the pointer,
  or empty for a work item in no slice. With no work items: "No work items."
- **History:** one line for each event of `history`, oldest first: the time, who, and a
  sentence. The epic the page is about is "it", or is left out:
  - "created the epic";
  - "changed the title", "changed the description", "changed the title and the
    description";
  - "placed AP-7 in it", for a work item that was in no epic before;
  - "moved AP-7 into it from epic 1";
  - "moved AP-7 out of it to epic 3";
  - "took AP-7 out of it".
- **In those sentences** the work item links to its Item page and the other epic to its
  Epic page.

**The Project page**

- **The sections, in this order:** Now, Last handoff, Slices, Epics, Started, Open,
  Recently done, Recent sessions. Since AP-96, Search comes first, before Now.
- **Epics** is a table, one row for each epic, in the order of their numbers: Epic, What
  it is for, State, Work items. Epic is "epic 2", linked. What it is for is the title.
  State is a mark. Work items is "4 of 4", with a bar that is filled as far as the work
  items are done, as in Slices. With no epics: "No epics."
- **Started, Open and Recently done stay as they are,** and so do the head's counts.

**The Item page**

- **The first line of the head names the epic after the slice:** " / ", then "epic 2",
  linked, a colon and the epic's title. A work item in no epic has "in no epic" there.
  So the line reads "AP / slice 3: You see … / epic 2: Quality", or "AP / in no slice /
  in no epic". The epic's link has no title under the pointer, as the slice's link
  beside it has none: the title follows the colon.
- **In its History, every epic named is a link:** in "placed it in epic 2", "moved it
  from epic 1 to epic 2" and "took it out of epic 1", both epics of a move included.

**The Slice page**

- **Its Work items table gains a column, Epic,** after Status: "epic 2", linked, with the
  epic's title under the pointer, or empty for a work item in no epic.

**The Activity page**

- **Every epic named in the feed is a link now,** in every sentence that names one:
  those of a creation, of each edit, and of each placing, both epics of a move included.

**The line the portal prints when it starts** names the new page's address after the
Slice page's, so its list of pages ends "/projects/{project}/items/{item},
/projects/{project}/slices/{slice} and /projects/{project}/epics/{epic}". Since
AP-246 it names no page: [the API design](api-and-mcp.md), "Where the portal listens".

**What AP-80 leaves as it is:** the briefing, the MCP tools and the Quality page.

**Left out, for slice 8, you read what a slice and an epic cost:** the tokens, the money
and the working time of each work item in the Epic page's table, the epic's own figures,
and the defects it caused. The design's "Where they are shown" asks for them on the Epic
page, as it does on the Slice page, which has none of them yet either.

### A slice and an epic named in a sentence (AP-60, AP-84)

Settled on 2026-12-05 by the human, for slices, and the same day for epics, with AP-84;
built with AP-60. Until then a sentence of the feed or of a history wrote "slice 3" and
"epic 2" as links with nothing under the pointer, against "What is kept about each",
which said that a page always writes the title beside the number.

**The rule, for every page**

- **Beside the number:** where slices or epics are listed, in a heading, in the head of
  a page, and in a row that has the room for it, as the table of the work items under
  way on the Activity page does. "slice 3: You see …", "Slice 3:" and the title, "Epic
  2" and the title, "slice 3, You see …".
- **Under the pointer:** in the other rows and in a sentence about something else,
  "slice 3" and "epic 2" are links with the title as the text shown under the pointer,
  and nothing beside them. Those rows did so already, and since AP-60 a sentence does
  too.
- **The title is the one it has now,** not the one it had when the sentence's event
  happened, as a work item's title in the feed is. "changed the title of slice 3" shows
  the new title under the pointer.

**What the answers gain**

- **An entry of the feed** gains `sliceTitle` when it has `slice`, `epicTitle` when it
  has `epic`, and `fromTitle` when it has `from`: the title, now, of the slice or the
  epic that the number names. They are the kinds `slice-created`, `slice-edited`,
  `item-placed`, `epic-created`, `epic-edited` and `item-placed-in-epic`. `from` is a
  slice on `item-placed` and an epic on `item-placed-in-epic`. The entries are those of
  `feed` in `GET /projects/{project}/activity`, `last` of each work item under way in
  its `work`, and `happened` of each session in `GET /projects/{project}/timeline`,
  which have the keys and the values the feed gives an entry. The timeline writes no
  sentence, so no page changes for it.
- **An event of a history** gains the same three keys in its `details`, beside the
  number each titles, on the same six kinds. The histories are those of
  `GET /projects/{project}/items/{item}`, of the retrospective's answer, which holds its
  work item's history, of `GET /projects/{project}/slices/{slice}` and of
  `GET /projects/{project}/epics/{epic}`.
- **No other key changes,** and no other kind of entry or event gains one. `itemSlice`
  and `itemEpic` stay as they are: they say where the work item is now. On a placing
  they may hold the same title as a new key; the sentence reads the new keys, and the
  page goes on not reading `itemSlice` and `itemEpic` on a placing.
- **On `slice-created` and `epic-created`,** `details` keeps the `title` given at the
  creation beside the new key, the title now. "created the slice" on its own page reads
  neither.
- **The titles are those of the event's own project:** slice 3 of AP and slice 3 of
  another project are two slices.
- **A number with no slice or epic of that number** gets no title key. It cannot happen
  today: a slice or an epic is never removed, and an event names only one that exists.
  The page then writes the link with nothing under the pointer.
- **What it costs:** the titles are read once for each answer, from the slices and the
  epics of the project, as `itemSlice` is read for the feed; no answer reads the log
  again for each entry.

**What the pages write**

- **The feed's sentences on the Activity page:** "created slice 3", "changed the title
  of epic 2", "placed AP-7 in slice 3", "moved AP-7 from slice 2 to slice 3" and "took
  AP-7 out of epic 1". Each slice and each epic in them has its title under the pointer,
  both ends of a move included.
- **The last thing that happened to a work item under way,** on the Activity page,
  which is a placing when it names a slice or an epic: "placed it in slice 3", "moved it
  from epic 1 to epic 2", with the same titles.
- **The History of the Item page and of the Retrospective page:** "placed it in slice
  3", "moved it from epic 1 to epic 2", "took it out of slice 2", with the same titles.
- **The History of the Slice page and of the Epic page:** the other slice or epic of a
  move, "moved AP-7 into it from slice 2" and "moved AP-7 out of it to epic 3", has its
  title under the pointer. The one the page is about is "it", or is left out, as
  before.
- **As it is written in the page,** as a row writes it:
  `<a href="/projects/AP/slices/3" title="You see what the work is for">slice 3</a>`.

**What AP-60 leaves as it is:** the briefing, the MCP tools, the messages on Telegram,
every place that writes the title beside the number already, such as the Item page's
head and the headings of Open on the Project page, and every row and place of a work
item that has the title under the pointer already, such as the Slice column of the Epic
page and the place after a sentence of the feed.

### Archiving an epic or a slice (AP-99)

Settled on 2026-12-08, on three choices of the human: archiving is refused while an
epic or a slice holds work that is not done, its done work items stay in it, and an
archived one is in no list but its own page still opens and says it is archived. It
follows "Archiving a work item" of [the API](api-and-mcp.md) wherever this block says
nothing.

**What an archived epic or slice is**

- **It is left out of every list of epics or of slices:** the Slices and the Epics of
  the Project page, `GET /projects/{project}/slices`, `GET /projects/{project}/epics`,
  the order of the slices, and the pick list and the earlier and next links of the
  Slice page and of the Epic page.
- **It still holds what it held:** its done work items, and its archived ones. Nothing
  else can be in it, as the rules below keep it so.
- **Every place that names it by its number still names it,** with its title as any
  slice or epic has it there: a work item's slice and epic on the Item page and in its
  answer, the Slice column of the Project page's Recently done, the Epic column of the
  Slice page and the Slice column of the Epic page, the place after a line of the feed,
  the rows of finished today on the Activity page, and every history. No work item that
  is open or started is in it, so the Project page's Open and Started and the Activity
  page's work under way never name it.
- **`GET /projects/{project}` leaves it out of `slices` and `epics`.** It gains
  `archivedSlices`: the archived slices that a row of `recentlyDone` is in, each with
  its number and its title, in the order of their numbers, so that the Slice column
  writes the title as for any. It is absent when there is none.
- **The epics of a slice's answer and the slices of an epic's answer** name an archived
  one too, with its title. An epic's `slices` are in the slices' order, and the archived
  ones after them, in the order of their numbers.
- **The Activity page's `work`** names the slice and the epic of each row of
  `doneToday` with its title, an archived one too.
- **Its own page opens,** and its state's mark is "archived", grey, the colour of the
  mark of an archived work item. It has no earlier and no next link. Its pick list
  lists the others, and none is picked. Its work items, its counts and its history are as for any.
- **The Item page writes "archived" after its title,** in grey, where it names the
  slice or the epic of a work item in it, a done one and an archived one alike. Every other place names it as before,
  and its link leads to its page, which says it.
- **Its number is never used again.** A slice or an epic created after it gets the
  next number that no slice or epic of the project ever had.

**Archiving: `POST /projects/{project}/slices/{slice}/archive`, and `.../epics/{epic}/archive`**

- **It takes `session`,** taken or left, as the archive of a work item does: with it the
  session is who did it and the call is its sign of life, without it an API caller is.
  Any session of the project may archive, and any API caller.
- **One that holds a work item that is open or started is refused with 409:** "Slice 3
  holds AP-5, AP-8 and AP-9, which are not done: take them out or archive them first."
  With one: "Slice 3 holds AP-5, which is not done: take it out or archive it first."
  It names every such work item, in the order created, the last two joined by "and".
  A started work item that no session holds is not done, and is named too.
- **It adds `slice-archived` or `epic-archived`,** with the slice or the epic.
- **One that is archived already adds nothing,** and is answered as any other.
- **It is answered** with 200 and the slice or the epic alone, as its edit is: with
  its `state` and its `counts`, and no history.

**Bringing back: `.../slices/{slice}/restore`, and `.../epics/{epic}/restore`**

- **It takes `session`,** as the archive does.
- **It adds `slice-restored` or `epic-restored`.** The slice or the epic is then in
  every list again, and its state is read from its work items as before.
- **A slice brought back goes last** in the order of the slices, as a slice created at
  that moment does.
- **One that is not archived adds nothing,** and is answered as any other.
- **It is answered** as the archive is.

**Both addresses**

- **The first of these that applies is the answer:** the body does not fit, 400; the
  project does not exist, 404; the session is not one of the project, 404; the session
  has ended, 409; the slice or the epic does not exist, 404; and for archiving alone,
  work in it that is not done, 409. The first four record nothing, and the last two
  only the sign of life.

**What an archived epic or slice takes, and what it refuses**

- **A work item put into it is refused with 409,** a new one and a placing alike, a
  done one too, and one placed in the archived slice it is in already: "Slice 3 is
  archived: restore it first."
- **A work item taken out of it, or moved from it to another,** is taken, as before.
- **A work item in it that is archived cannot be brought back** while it is, with 409:
  "AP-5 is in slice 3, which is archived: take it out or restore slice 3 first." It is
  the last refusal of the restore, after the work item does not exist. When its slice
  and its epic are both archived, the line names the slice. So an archived slice or epic
  never holds work that is not done.
- **An order of the slices names the slices that are not archived,** each once. One
  that names an archived slice is refused with 400, as one that names a slice that does
  not exist: the slice is named under "Not a slice". The refusal's line starts "The
  order must name every slice of the project that is not archived, once.", whether a
  slice is archived or not.
- **An edit of its title or its description is taken,** as on any.

**In the answers**

- **`state` takes the value `archived`** wherever an answer gives the state of an
  archived slice or epic: `GET` of one, and the answers of its edit, its archive and its
  restore when it is still archived.
- **A work item's own answer names its slice and its epic with `archived` true** when
  that one is archived, and with no such field otherwise. The Item page reads it. Every
  other answer names one by its number and its title alone, as before.
- **The feed gains four kinds of entry,** `slice-archived`, `slice-restored`,
  `epic-archived` and `epic-restored`, each with the slice or the epic, its title, and
  `session` if one did it.
- **Their sentences** are "archived slice 3" and "brought slice 3 back", with the title
  under the pointer as a sentence of the feed has it. On the Slice page and the Epic
  page they read "archived it" and "brought it back". Their mark is "change", grey. No
  message goes to Telegram, as for every line of the kind "change".

**Left out**

- **A done slice:** closing a slice is not built. The work item that builds it says
  whether a done slice can be archived.
- **The MCP tools:** an agent archives through REST, as it creates and orders slices.
  They come with the tools for slices, in "The tools" above.
- **A list of the archived,** on a page or at an address, as the human chose: one is
  reached by its number, from a work item in it or from the feed.

## Tried on this build's own work

The lead sorted this build's 49 work items on 2026-12-05, to see whether the rules hold
on real work. It is a test of the design, not the grouping itself: that is made on the
portal once this is built.

The grouping itself is on the portal since 2026-12-05: slices with AP-53, and epics with
AP-81. The epics there are the eight below and two more, "Commits and pushes" and "How
this build works", for work that came after this trial. AP-3, moving the build's
tracking to the portal, went to the second of them, and "Running the portal" got the
longer title "Running the portal and keeping its code simple". The Project page has the
grouping as it is now.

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
