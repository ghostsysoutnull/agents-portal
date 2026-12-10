# Review of the addresses: the API, the pages, and how a page is found

Status: written on 2026-12-09, with AP-240. The human chose all five changes the same
day. Slice 21, You reach every page and every address from any page, holds them as
AP-242 to AP-246, in the order of "The changes, ranked". All five were designed and
built on 2026-12-09, and a sixth with them: AP-260, the link "This page as JSON" on the
page of pages and API. What follows is the review as it was written, before them.

What was read: the table of routes of the running code, built over an empty record, and
the pages of the running portal on `127.0.0.1:4270`, fetched one of each kind, with the
links each one holds.

## In short

- **The portal answers at 77 addresses.** 64 are the REST API under `/api`, 10 are
  pages, and 3 are for agents and for Claude Code: `/mcp/{project}`, `/v1/logs` and
  `/setup`.
- **A page's address is its REST address without `/api`.** That rule holds for 9 of the
  10 pages, and it is the best thing about the addresses: put `/api` in front of a page's
  address and you read what the page was made from.
- **No page is hidden behind a missing link, but two are close.** The Projects page,
  `/`, is linked from no other page. The Worktrees page is linked from one place only.
- **What is hidden is not a page, it is what the record holds and no page shows.** 9 of
  the 25 addresses that read have no page: the event log, all the handoffs, all the
  sessions, all the commits and all the questions among them.
- **There is no menu.** A human finds a page by going back to the Project page and
  reading its head. Nothing lists the pages.
- **A page that lists every address is worth building, and it is cheap,** because the
  code already holds the table of routes. It is change 2 below.

## The addresses in figures

| What | Count | Who calls it |
| --- | --- | --- |
| REST addresses that read, `GET` under `/api` | 25 | The pages, the MCP tools, the Telegram sender, an agent with `curl` |
| REST addresses that write, `POST` under `/api` | 39 | The MCP tools, the scripts of a repository, two buttons of the Activity page |
| Pages | 10 | A human, in a browser |
| `POST /mcp/{project}` | 1 | Claude Code, for the MCP tools |
| `POST /v1/logs` | 1 | Claude Code's telemetry |
| `GET /setup` | 1 | An agent that sets up another repository |

[The API and the MCP tools](api-and-mcp.md) names 62 of the 64 REST addresses. The two it
leaves out, the `restore` of a slice and of an epic, are in
[epics and slices](epics-and-slices.md). So the docs are whole. But the list is spread
over 2,048 lines of one doc and parts of eleven others, and nothing lists the addresses
the running code has.

## Each page and the address it is made from

| Page | Its address | Made from | Linked from |
| --- | --- | --- | --- |
| Projects | `/` | `/api/standings` | No page |
| Project | `/projects/{project}` | the same under `/api`, and `/search` when searching | Every page's head |
| Activity | `…/activity` | `…/activity` and `…/timeline` | Projects, Project |
| Quality | `…/totals` | `…/totals` and `…/retrospectives` | Projects, Project |
| Worktrees | `…/worktrees` | the same | Project only |
| Item | `…/items/{item}` | the same | Every page but Projects |
| Slice | `…/slices/{slice}` | the same, and `…/slices` | Project, Activity, Item, Slice |
| Epic | `…/epics/{epic}` | the same, and `…/epics` | Project, Activity, Item, Slice, Epic |
| Retrospective | `…/retrospectives/{n}` | the same | Quality, Retrospective, and a retrospective's own Item page |
| Session | `…/sessions/{n}` | the same | Every page |

Three things do not follow the rule or the name:

- **The Projects page is at `/`, and `/projects` is no page.** Every other page's address
  starts with `/projects/`, so cutting an address back to `/projects` looks right and
  answers "There is no address".
- **The Quality page is at `/totals`.** The page is called Quality, and its address says
  totals.
- **The Telegram page, at `/telegram`, is designed and not built.** AP-168, the Telegram
  page with the connection, the switches and every question, holds it.

## How a human finds a page today

- **The Project page is the only hub.** Its head has three links: Activity, Quality,
  Worktrees. Its lists link to the slices, the epics, the work items and the last 20
  sessions.
- **Every other page has one way out: the project's name in its head.** From Activity to
  Quality is two clicks, through the Project page. The Activity page is the one the human
  keeps open, and it links to neither Quality nor Worktrees.
- **Nothing links to the Projects page.** With one project that costs nothing. With two,
  moving from one project to the other means typing `/` in the address bar.
- **A wrong address answers as the API does, not as a page does.** `/projects/AP/slices`
  in a browser shows `{"refusal":"There is no address GET /projects/AP/slices: check the
  method and the path."}`, with no link back. An unknown project, work item or slice does
  get a page.
- **The line the portal prints when it starts names 6 of the 10 kinds of page.** It leaves
  out Quality, Worktrees, Retrospective and Session.

## What the record holds and no page shows

Each of these is read by an address today, and by no page.

| Address under `/api/projects/{project}` | What it holds now, for this build | What a page shows of it |
| --- | --- | --- |
| `/sessions` | 77 sessions | The last 20, on the Project page. An older one is reached only from a link in a text |
| `/handoffs` | 72 handoffs | The last one, on the Project page, and each on its Session page |
| `/questions` | 224 questions | Those that wait, on the Activity page. The Telegram page would list them all |
| `/commits` | Every commit | A work item's own commits, on its Item page |
| `/events` | The whole event log | The feed of the Activity page, in sentences |
| `/items` | Every work item, with filters | The open, the started and the recently done. The 3 archived are on no list, and the page's search leaves them out |
| `/repository` | The remote and the branches | The links to GitHub |
| `/briefing` | What a lead reads at its start | Nothing: it is for an agent |
| `/retrospectives/since-last` | The work since the last retrospective | Nothing: it is for an agent |

The last two are right as they are. The first six are where "hidden" is true.

## The changes, ranked

Each is small beside a slice. The first two answer the two questions asked.

1. **One line of links on every page.** In the head of every page: Projects, and for a
   page of a project its Activity, Quality and Worktrees. It makes the Projects page
   reachable, and takes Activity to Quality in one click. It is the same three links the
   Project page's head has now, shown everywhere.
2. **A page that lists every address, at `/api`.** `/api` answers "There is no address"
   today. The page is made from the code's own table of routes, so it cannot fall behind
   the code. Each row has the method, the address, one line that says what it does, and
   who calls it. An address that reads, and needs nothing but a project, is a link to its
   answer for the project chosen. The one line for each address is new text, kept beside
   the address in the code, and a test fails when an address has none. The pages are
   listed on it too, above the API, so it is also the list of pages that is missing
   today. A link to it stands at the foot of every page.
3. **A wrong page address answers with a page.** Outside `/api`, `/mcp` and `/v1`, an
   address that is not found answers with the portal's own page, with the line of
   refusal and links to the Projects page and to the list of addresses.
4. **A page of all sessions, at `/projects/{project}/sessions`.** The Project page's
   "Recent sessions" ends with a link to it. Each row is what that list shows now. With
   it every handoff is one click away too, on its Session page.
5. **The line at the start names no page, and points to `/api`.** It cannot fall behind
   again.

Left as they are, on purpose:

- **`/totals` for the Quality page.** A second address for the same page gains little,
  and the rule "a page's address is its REST address without `/api`" would break.
- **The questions.** AP-168, the Telegram page, already holds them.
- **The event log and all the commits.** Change 2 makes both one click away as the API
  answers them, which is enough until someone misses a page for them.

## What change 2 needs before it is built

It is a new page, so it goes the way every page went: a line in
[the scope](../scope/scope.md), then its design in [the pages](pages.md), with a sample
of the look for the human to judge. Two things to settle in the design:

- **Whether an address that writes is shown.** The review's answer is yes, as text and
  with no button: the page is a list to read, and writing stays with the tools.
- **Whether the page says what an address takes and answers.** The review's answer is
  no, not in the first version. The design docs have it, and the row can name the doc.
