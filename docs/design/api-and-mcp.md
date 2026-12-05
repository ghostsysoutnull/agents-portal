# Design: the API and MCP surface

Status: agreed on 2026-12-04.

Part 4 of the design. It lists what agents and other callers can ask of the portal. It
builds on [the records](records.md), [the session exchange](session-exchange.md) and
[capture](capture.md).

## One surface, two doors

- **The REST API is the complete surface.** Everything the portal records can be read
  through it, and every change can be made through it.
- **The MCP server is a thin layer over REST.** Each MCP tool maps onto REST calls. It
  exists so that an agent's everyday calls are few and short.

Agents can use either door. A human, a script or the pages use REST.

## How a call is identified

- **Project:** the repository's MCP registration names the project, so no MCP call has to.
  A REST call names the project in its address.
- **Session:** `lead` answers with the session's number, and every later MCP call passes
  it. The server keeps nothing between calls, so restarting the portal loses nothing. A
  REST call that acts for a session names the session.
- **Who:** a call made for a session is recorded as that session. Any other call is
  recorded as an API caller.
- **No login.** The first version trusts its callers, since the scope has one human.
- **The local port is closed to web pages.** The portal listens on `127.0.0.1` only,
  checks each request's host, and accepts only JSON on writes. A page open in the human's
  browser cannot post to it.

## The MCP tools

Seven tools: six for everyday work and one for rare changes.

| Tool | What it does | What it answers |
| --- | --- | --- |
| `lead` | Opens a session. Passes which agent it is and the Claude Code session id. | The briefing, with the session's number. |
| `claim` | Claims an item by id, or creates a new item and claims it. | The item's detail with its notes, or a refusal naming the session that holds it. |
| `finish` | Marks the held item done. Can carry a closing note. For a defect, carries the cause item. | A one-line confirmation. |
| `defect` | Files a defect without claiming it. | The new item's id. |
| `look_up` | Returns one item's detail by id, or searches by text. | The detail, or a short capped list of matches. |
| `handoff` | Records done, left and learned, marks the finished items done, and ends the session. | A one-line confirmation. |
| `manage` | Rare changes: create an item without claiming it, edit an item, reorder the open work, archive, add a note, record or correct a defect's cause, release a claim. Takes the name of the action and its fields. | A one-line confirmation. An unknown action is answered with the list of actions. |

Every tool other than `lead` takes the session's number.

Every answer is short. A refusal says in one line what is wrong and what to do next.

### Notes

A note is a remark on a work item. Notes reach the portal in three ways:

- **At handoff:** what the "left" section says about an unfinished item is kept as a note
  on that item.
- **At finish:** the closing note.
- **At any time:** through `manage`.

An item's notes come back with its detail, so a later session that claims the item reads
them even when the handoff that carried them is long gone.

### Search

`look_up` with a text searches a project's items, notes and handoffs. It can be narrowed
by kind and status. Each match is one line: the item's id, kind, status and title, and the
line that matched. The list is capped.

Agents need it for two things: checking whether a defect was already filed, and finding
the item that caused one.

## The skills

Two skills live in the repository:

- **`/lead`** tells the agent to call `lead` with the session id, read the briefing, pass
  the session's number on every later call, and put the id of the item it works on in
  commit messages and pull request titles.
- **`/handoff`** tells the agent to write the three sections and call `handoff`.

The item id in commit messages is how a faulty line of code leads back to the work item
that caused it. The portal does not create or record pull requests in the first version.

## The REST API

Reading goes by thing. Writing goes by action, because the record is a log of actions.
Nothing is deleted through the API.

The addresses in the two tables below sit under `/api`: `GET /projects` is called as
`GET /api/projects`. That leaves `/projects/...` free for the pages.

### Reading

| Address | What it returns |
| --- | --- |
| `GET /projects` | All projects. |
| `GET /projects/{project}` | One project, with counts of its items by status. |
| `GET /projects/{project}/briefing` | The briefing a lead would get, without opening a session. |
| `GET /projects/{project}/items` | Items, filtered by kind, status and text. |
| `GET /projects/{project}/items/{item}` | One item: detail, notes, history, cost and time, its cause if it is a defect, and the defects it caused. |
| `GET /projects/{project}/sessions` | Sessions, live, ended and dead. |
| `GET /projects/{project}/sessions/{session}` | One session: runs, claims, cost and time, and its handoff. |
| `GET /projects/{project}/handoffs` | Handoffs, newest first. |
| `GET /projects/{project}/search` | Text search over items, notes and handoffs. |
| `GET /projects/{project}/totals` | Cost, time and defects, grouped by kind of work, model and effort. |
| `GET /projects/{project}/events` | The log itself, from a given time. |

### Writing

| Address | What it does |
| --- | --- |
| `POST /projects` | Creates a project. |
| `POST /projects/{project}/archive` | Archives a project. |
| `POST /projects/{project}/lead` | Opens a session and returns the briefing. |
| `POST /projects/{project}/order` | Sets the order of the open work. |
| `POST /projects/{project}/items` | Creates an item of any kind, a defect included. |
| `POST /projects/{project}/items/{item}/claim` | Claims the item for a session. |
| `POST /projects/{project}/items/{item}/release` | Ends the claim on the item. |
| `POST /projects/{project}/items/{item}/finish` | Marks the item done. |
| `POST /projects/{project}/items/{item}/edit` | Changes the title, description or kind. |
| `POST /projects/{project}/items/{item}/note` | Adds a note. |
| `POST /projects/{project}/items/{item}/cause` | Records or corrects a defect's cause. |
| `POST /projects/{project}/items/{item}/archive` | Archives the item. |
| `POST /projects/{project}/sessions/{session}/handoff` | Records the handoff and ends the session. |

### Two more addresses

- **Telemetry intake:** the address Claude Code's reports are sent to.
- **Setup guide:** `GET /setup` returns a short plain-text guide for an agent.

## Setting up a repository

1. The agent reads the setup guide.
2. It creates the project with `POST /projects`.
3. It writes the MCP registration and the two skills into the repository.
4. The next session in the repository starts with `/lead`.

Two steps stay with the human, and neither is the portal's to remove:

- Claude Code asks the human to approve a repository's MCP server the first time.
- Telemetry is switched on once per machine, in the human's own settings.

## To test when building

Nothing. The two tests that stood here checked that the server could tell sessions apart
by their connection. Passing the session's number on each call removed the need.