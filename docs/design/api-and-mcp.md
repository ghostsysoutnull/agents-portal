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

Eleven tools: nine for everyday work, one for rare changes and one for a retrospective.
`finding` was added on 2026-12-05, with AP-36, `retrospective` on 2026-12-06, with
AP-123, and `ask` and `answered` on the same day, with AP-115.

| Tool | What it does | What it answers |
| --- | --- | --- |
| `lead` | Opens a session. Passes which agent it is and the Claude Code session id. Since AP-224, the folder it works in: [worktrees](worktrees.md). | The briefing, with the session's number. |
| `claim` | Claims an item by id, or creates a new item and claims it. | The item's detail with its notes, or a refusal naming the session that holds it. |
| `finish` | Marks the held item done. Can carry a closing note. For a defect, carries the cause item. | A one-line confirmation. Since AP-124, a second line when a retrospective is due. |
| `defect` | Files a defect without claiming it. | The new item's id. |
| `finding` | Records a finding on the held item: a fault that a review or a check caught, or a report of one that was rejected. | A one-line confirmation, with the finding's number. Since AP-56, or a true remark about later work, with `forLater`. |
| `look_up` | Returns one item's detail by id, or searches by text. The search was built on 2026-12-06, with AP-24: "Search" below. | The detail, or a short capped list of matches. |
| `ask` | Gives the portal a copy of a question the agent writes in full at the terminal, with its options: it is recorded, since AP-164 with the Telegram switch on or off, and reaches the human on Telegram while the switch is on. Added with AP-115: [questions on Telegram](telegram-questions.md) has its rules. | The question's number. Until AP-164, with Telegram off or not connected, a line that said so and that nothing was recorded. |
| `answered` | Records the answer the human typed at the terminal to a question given with `ask`. Added with AP-115. | A one-line confirmation, or the answer that holds, or why the question was closed. The answer that holds says where it was given: at the terminal, on Telegram, or since AP-119 on the page, `Question 4 was answered on the page already.` |
| `tell` | Tells the human something that needs no answer: it is recorded, shown on the pages, and reaches the human on Telegram while the switch is on. Added with AP-294: [a message from an agent](agent-messages.md) has its rules. | `Recorded message N.` |
| `handing_off` | Says the session has started its handoff. Added with AP-261: [the timeline](timeline.md), "A session whose handoff has started". | A one-line confirmation. |
| `handoff` | Records done, left and learned, marks the finished items done, and ends the session. | A one-line confirmation. |
| `manage` | Rare changes: create an item without claiming it, edit an item, reorder the open work, archive and since AP-27 bring back, add a note, record or correct a defect's cause, release a claim. Takes the name of the action and its fields. | A one-line confirmation. An unknown action is answered with the list of actions. |
| `retrospective` | Starts or takes over the project's retrospective, or reads them. Since AP-125, also makes a kind of fault and sorts findings into kinds, and since AP-126 makes a suggestion and sets its state. Takes the name of the action and its fields. Only the skill `/retrospective` calls it. Added on 2026-12-06, with AP-123: [the retrospective](retrospective.md), "The rules in full". | For `start`, the retrospective the session holds and the reading; for `read`, the reading; since AP-125, for `kind` the new kind and for `sort` how many findings changed kind, each with the reading; since AP-126, for `suggest` and `state` the suggestion and the list of suggestions. The reading is the list of retrospectives, since AP-125 the kinds and the findings under no kind, and since AP-126 the suggestions with their figures, and since AP-144, for `start` and `read` alone, the defects with a cause and the work items finished since the last retrospective, from their own address. An unknown action is answered with the list of actions. |

Every tool other than `lead` takes the session's number.

Every answer is short. A refusal says in one line what is wrong and what to do next.

### Notes

A note is a remark on a work item. Notes reach the portal in three ways, and since
AP-56 in a fourth: the portal adds one to the work item that a finding for later
concerns, as [review findings](review-findings.md), "A finding for later (AP-56)", says.

- **At handoff:** what the "left" section says about an unfinished item is kept as a note
  on that item.
- **At finish:** the closing note.
- **At any time:** through `manage`.

An item's notes come back with its detail, so a later session that claims the item reads
them even when the handoff that carried them is long gone.

### Search

`look_up` with a text searches a project's items, notes and handoffs. It can be narrowed
by kind and status. Each match is one line: the item's id, kind, status and title, and the
line that matched. The list is capped. Since AP-24: a handoff is a match too, and its
line has its session and its time in place of an id and a title, as "The tool" below
says.

Agents need it for two things: checking whether a defect was already filed, and finding
the item that caused one.

**The rules of the search**

Settled on 2026-12-06, with AP-24. They hold for the `look_up` tool with a text, for
`GET /projects/{project}/search`, and for the text filter of
`GET /projects/{project}/items`.

*What is searched, and what matches*

- **The texts searched** are, for each work item of the project that is not archived
  (since AP-27: "Archiving a work item" below), its title, its
  description and each of its notes, and for each handoff of the project, its three
  parts: done, left and learned. A closing note is a note, and is searched as one.
  Findings are not searched.
- **The search text is split into words** at white space. White space is what
  JavaScript's `\s` is: spaces, tabs, line breaks, the no-break space and the like.
- **A text with no word,** the empty one and one of white space alone, is refused at
  both doors: by the address with 400, and by the tool with the address's line, as
  every refusal of the API is passed on. The record itself finds nothing for such a
  text: no match, and no work item for the filter.
- **A text searched is split into lines** at its line breaks: `\r\n`, `\r` or `\n`, as
  the texts read back are split. A title is one line.
- **A line matches when it holds every word,** each as a part of the line, anywhere in
  it and in any order: "hand none" matches "An empty handoff reads none". Letters are
  compared with no regard to capitals: the word and the line are both put in small
  letters, with JavaScript's `toLowerCase`, and then compared as they are. Nothing else
  is folded and nothing is normalised: "é" is not "e".
- **A word is taken as it is written.** A ".", a "*", a "%" or a "_" in it stands for
  itself.
- **The words must be in one line.** Two words on two lines of a description do not
  match, and neither do two words in two texts of one work item, or in two parts or on
  two lines of one handoff.

*The matches*

- **A work item is one match at most,** and so is a handoff: the first of its lines that
  matches. A work item's lines are looked at in this order: its title, its description
  from the top, then its notes, oldest first, each from the top. A handoff's: done, left,
  learned, each from the top.
- **A work item's match** is `item`, its id, `kind`, `status` and `title` as they are
  now, `where`, one of `title`, `description` and `note`, and `line`.
- **A handoff's match** is `session`, the number of the session that handed off, `at`,
  `where`, one of `done`, `left` and `learned`, and `line`.
- **`line` is the line that matched,** without the white space at its start and its end.
  For `where` `title` it is the title, without that white space too, while `title` is
  the title as it is.
- **The order:** the work items' matches first, in the order the work items were
  created, then the handoffs' matches, newest first. Of two handoffs of one moment, the
  one recorded later comes first, as on `GET /projects/{project}/handoffs`.
- **At most 20 matches are answered,** the first 20 of that order, with `notShown`, the
  number of matches beyond them, 0 when there is none.
- **`kind` and `status` narrow the search** to the work items of that kind, of that
  status, or of both when both are given. With either of them no handoff is a match.
- **A search finds nothing of another project.**

*The address*

- **`GET /projects/{project}/search`** takes `text`, which is needed, and `kind` and
  `status`, each taken or left. It answers 200 with `matches` and `notShown`. With
  nothing found `matches` is empty and `notShown` is 0.
- **It is refused with 400** when `text` is missing or has no word, when `kind` is not
  one of feature, defect and task, or `status` not one of open, started and done, and
  since AP-27 archived. A
  project that does not exist is refused with 404.
- **Which refusal comes first:** with no session named, the 400, then the project's 404.
  With a session named, the refusals every read with a session has come before the 400:
  404 for a project or a session that does not exist, 409 for a session that has ended.
  When two fields do not fit, the line names one of them, and no test pins which.
- **The line for a text with no word** is the one every input that does not fit has,
  with "a search text has at least one word" as what is wrong at `text`.
- **It is a read:** it records nothing with no session, and with one it is that
  session's sign of life, as every `GET` is.

*The text filter on the list of work items*

- **`GET /projects/{project}/items` takes `text`,** beside `kind` and `status`. With it
  the list keeps the work items that the search would match by their title, their
  description or a note, by the same rule of words and lines.
- **The list is as without it:** whole work items under `items`, in the order created,
  and not capped. No line that matched is named.
- **A `text` with no word is refused with 400,** as in the search, and the refusals
  come in the same order.

*The tool*

- **`look_up` takes `item` or `text`,** one of the two, each a text of at least one
  character. With both, or with neither, it is refused: "Give `item` to read a work
  item, or `text` to search, and not both."
- **`kind` and `status` are taken with `text` only.** With `item` they are refused:
  "`kind` and `status` narrow a search: give them with `text`." When both refusals
  apply, the one on `item` and `text` is the answer.
- **These two refusals are the tool's own:** it makes them before it calls the API. So
  neither is the session's sign of life, and neither can tell a session that it was
  taken for dead. The call is measured as every call of a tool is.
- **An input that does not fit comes before them:** a `kind` or a `status` that is not
  one of its values, or an `item` or a `text` that is not a text of at least one
  character, is refused as every input of a tool that does not fit.
- **A `text` with no word passes the tool** and is refused by the address, so with an
  `item` beside it the tool's own refusal is the answer.
- **With `text` the tool calls** `GET /projects/{project}/search` with the session, so
  the search is the session's sign of life, as reading a work item is.
- **The tool says what it does:** "Read a work item's detail by id, or search the
  project by text." Its fields: `item`, "Work item id, to read one work item"; `text`,
  "Words to search for, in place of item: finds the work items, notes and handoffs with
  a line that holds every word"; `kind`, "With text: only work items of this kind";
  `status`, "With text: only work items of this status".
- **The answer is plain text,** a section "Matches" as the briefing's sections are: a
  heading and one line for each match, each starting with "- ", or "Matches: none".
- **A work item's line** is its id, kind, status and title, as "AP-47 defect, done:"
  and the title, then " | ", `where`, ": " and `line`. The status stands alone: a
  search's line does not say who holds a started work item, which only the first line
  of a detail does. In full:
  "- AP-47 defect, done: An empty part reads nothing | note: Seen by a reviewer". A match
  in the title ends after the title.
- **A handoff's line** is "handoff of session 15, at " and the time, then " | ", `where`,
  ": " and `line`: "- handoff of session 15, at 2026-12-06T16:10:23Z | left: Next: the
  human chooses."
- **When matches are not shown, the section's last line says** "- and 4 more: narrow
  the search". It starts with "- " as the lines of the matches do, as the briefing's
  line that counts its open items does.

*Left out*

- **A search box on the Project page.** It reads this address, and is a work item of
  its own. Built on 2026-12-06, with AP-96: [the pages](pages.md), "The Project page's
  search box (AP-96)".
- **A ranking.** The matches are in the order above, whatever they match best.
- **Findings and commits' messages** are not searched.

### Settled while building

Settled on 2026-12-05, with the MCP tools of slice 1.

**The server**

- **It is served by the portal itself,** over HTTP, at `/mcp/{project}`. The project in
  the address is how the repository's registration names it.
- **It keeps nothing between calls.** Each request is answered on its own, with no MCP
  session.
- **The same door as REST:** the host check and JSON only.
- **Only `POST` is answered.** There is no stream to open, so a `GET` gets 405.
- **A tool calls REST inside the portal,** with no second trip over the network.
- **Every REST call a tool makes names the session,** reads included, so every tool call
  is a sign of life.

**What each tool takes**

| Tool | Takes | REST calls |
| --- | --- | --- |
| `lead` | `agent`, and `claudeCodeSessionId` if there is one. Since AP-224, `folder` if there is one. | `POST .../lead` |
| `claim` | `session`, and `item`, or else `kind`, `title` and `description` for a new one. Since AP-179, `sessionName` if the claim names the session: [session names](session-names.md). | `POST .../items/{item}/claim`, or `POST .../items` with `claim` |
| `finish` | `session`, and `closingNote` and `cause` if any | `GET .../sessions/{session}` for the held item, then `POST .../items/{item}/finish` |
| `defect` | `session`, `title`, `description` | `POST .../items` |
| `finding` | `session`, `foundBy`, `text`, and one of `countsAgainst` and `rejected`, and `foundByRun` and `countsAgainstRun` if any | `GET .../sessions/{session}` for the held item, then `POST .../items/{item}/finding`. Since AP-56, one of the three: these two and `forLater`. |
| `look_up` | `session`, and `item`, or else `text` with `kind` and `status` if any. The search was added on 2026-12-06, with AP-24. | `GET .../items/{item}`, or `GET .../search` |
| `ask` | `session`, `text`, and `options` if any. Added with AP-115. | `POST .../questions` |
| `answered` | `session`, `question`, `answer`. Added with AP-115. | `POST .../questions/{number}/answer` |
| `tell` | `session`, `text`. Added with AP-294. | `POST .../messages` |
| `handing_off` | `session`. Added with AP-261. | `POST .../sessions/{session}/handing-off` |
| `handoff` | `session`, `done`, `left`, `learned`, and `itemsDone` and `itemsLeft` if any | `POST .../sessions/{session}/handoff` |
| `manage` | `session`, `action`, and the fields of the action: `item`, `kind`, `title`, `description`, `text`, `items`, `cause`. Built with AP-25. | One call, by the action: "The `manage` tool, a claim released and a cause recorded later (AP-25)" below has the table. |

**What each tool answers**

- **Plain text, not JSON,** since the agent pays for every character.
- **The briefing** starts with the session's number. Its sections follow in the order of
  the [session exchange](session-exchange.md), and an empty section says "none". A work
  item is one line: id, kind and title. Since AP-124 the section "Retrospective" is the
  one exception: with nothing to say it has no line at all. Since AP-126 the list of
  suggestions still watched follows it, and is left out too when there is none.
- **A part of the last handoff that is empty says "none" too,** on its label's line:
  "Left: none". Empty is a text with no character, or with nothing but white space:
  spaces, tabs, line breaks and the like. Any other text is written under its label, as
  [the texts](texts.md), "What agents read back", says. So it is for each of Done, Left
  and Learned. Settled on 2026-12-06, with AP-47: until then such a part read "Left: "
  with nothing after it.
- **An item's detail** is its id, kind, status, title and description, then its notes,
  its cause and the defects it caused. It leaves the history out. `claim` answers it
  without the defects it caused; `look_up` has them. Since AP-179, `claim`'s text ends
  with one line on the session's name: [session names](session-names.md), "The tools". Since AP-89, the detail's
  first line in `look_up` also says who holds the work item: "Who holds a work item"
  below.
- **A refusal** is REST's one line, marked as an error. For an unknown project it is
  followed by the keys of the projects that exist.
- **A session that came back** is told so in the first line: that it was taken for dead,
  and whether it got its work item back before the call. The tool's own answer follows,
  so a claim on another work item reads in the order things happened.
- **`finish` by a session that holds nothing** is refused, and told to claim first.
  `finding` too.
- **`finding`** answers the work item, the finding's number, and whether it is a fault or
  rejected. `look_up` lists a work item's findings after its notes, one line each, and
  `claim` leaves them out.
  Since AP-56, or that it is for later, with the work item it was noted on: [review findings](review-findings.md), "A finding for later (AP-56)".
- **A text of several lines is written under its label,** each line indented by two
  spaces more: a description and a note. A section of the last handoff is always written
  so, whatever its length, unless it is empty: since AP-47 an empty one reads "none" on
  its label's line. Changed on 2026-12-05, with AP-46: [the texts](texts.md),
  "What agents read back", has the rule, and what each field that takes a text says in
  its description. The server also gives its instructions when an agent connects: the
  rules for every text.

`look_up` by text and the `manage` tool come with S4-01 and S4-02. Since AP-24, built
on 2026-12-06, `look_up` searches by text. Since AP-25, built on 2026-12-07, `manage`
is built: "The `manage` tool, a claim released and a cause recorded later (AP-25)"
below.

**Who holds a work item, in `look_up`**

Added on 2026-12-06, with AP-89. On that day session 16 read AP-58, commits and pushes
shown on the pages, with `look_up` and offered the human to build it, while session 15
held it: the text said "started" and named no session.

The first line of a work item's detail is `{id} {kind}, {status}: {title}`. In the text
of `look_up`, and nowhere else, the status is followed by who holds the work item. For a
session that came back from dead, the answer starts with the line that says so, and the
detail's first line is the second line of the answer.

| The work item | The detail's first line |
| --- | --- |
| A claim on it has not ended | `AP-58 feature, started, held by session 15: {title}`. Since AP-179, a session with a name is written with it: `held by session 15 "commits shown"`. |
| No claim on it is open, and its status is `started` | `AP-58 feature, started, not held: {title}` |
| No claim on it is open, and its status is `open` or `done` | `AP-58 feature, open: {title}`, as before |
| It is archived. Added on 2026-12-06, with AP-27. | `AP-58 feature, archived: {title}` |

- **The claim that has not ended** is the one without `endedAt` among the `claims` that
  `GET .../items/{item}` answers, and the session named is its `session`. "Claims in
  answers" below says when a claim ends. There is at most one. The first row is tried
  first, then the second, whatever the status.
- **A session found dead no longer holds it,** when another session asks: its claim
  ended at its last sign of life, so the line reads `not held`.
- **When the dead session itself asks,** the call is its sign of life and comes before
  the reading, as for every tool. It gets the work item back when no other session took
  it, and the line reads `held by` its own number. When another session took it, the
  line names that session.
- **The session that asks is named like any other:** `held by session 16` when session
  16 asks and holds it. It knows its own number.
- **The words are the ones already shown:** "held by session 15" as in the briefing's
  claims, and "not held" as in the Project page's list of started work items.
- **The text of `claim` keeps its first line,** `AP-58 feature, started: {title}`: the
  session that claimed is the one that holds it, and the address it calls answers no
  `claims`. A detail whose answer has no `claims` gets no word on who holds it. No
  other tool writes a work item's detail.
- **Nothing else of `look_up` changes:** what it takes, its refusals, the sign of life
  it records for the session that asks, and the lines after the first. REST answers
  nothing new, and the briefing is as it was. Since AP-24, on 2026-12-06, `look_up`
  takes a `text` to search with, and a line of a search names no holder: "Search" above.

**The registration and the skills**

- **The registration** is an entry named `agents-portal` in the repository's `.mcp.json`,
  with the project's key at the end of its address. Its template is `templates/mcp.json`.
- **The two skills,** three since AP-127 with `/retrospective`, are kept as templates in
  `templates/skills/`, and are copied to a
  repository's `.claude/skills/` at setup. Since AP-116 the `/lead` skill's folder holds
  the waiting script too, `wait-for-answer.py`, and `templates/settings.json` is copied
  to the repository's `.claude/settings.json`, for the one entry that lets the script
  run with no prompt. Since AP-180 the folder also holds `tab-title.py`, which sets the
  title of the terminal's tab, and the settings hold its entry and the setting that
  stops Claude Code's own title: [session names](session-names.md), "The terminal's tab
  reads the session's number and name (AP-180)".
- **`/lead` passes the Claude Code session id** that Claude Code writes into the skill's
  text when it loads it. Since AP-224 it also passes the folder it works in, as
  `git rev-parse --show-toplevel` prints it: [worktrees](worktrees.md).

## The skills

Two skills live in the repository, and since AP-127 a third:

- **`/lead`** tells the agent to call `lead` with the session id, read the briefing, pass
  the session's number on every later call, and put the id of the item it works on in
  commit messages and pull request titles. Since AP-116 it also says how to ask the
  human a question: `ask`, the waiting script in the background, and `answered`.
- **`/handoff`** tells the agent to write the three sections and call `handoff`. Since
  AP-261, it first calls `handing_off`.
- **`/retrospective`,** since AP-127, takes the agent through a retrospective with the tool
  `retrospective`: start, sort the findings into kinds, judge the suggestions in effect,
  make at most three, put them into effect in commits, and close. Since AP-127 `/lead`
  sends the agent to it when `finish` or the briefing says one is due, unless the human
  says not now. Those lines of `finish` and the briefing were off on this build's portal
  until AP-129 turned them on, on 2026-12-06. [The retrospective](retrospective.md), "The skill".

The item id in commit messages is how a faulty line of code leads back to the work item
that caused it. The portal does not create or record pull requests in the first version.

## The REST API

Reading goes by thing. Writing goes by action, because the record is a log of actions.
Nothing is deleted through the API.

The addresses in the two tables below sit under `/api`: `GET /projects` is called as
`GET /api/projects`. That leaves `/projects/...` free for the pages.

### Reading

The addresses of slices and of epics follow the rules in
[epics and slices](epics-and-slices.md), "The rules in full".

| Address | What it returns |
| --- | --- |
| `GET /projects` | All projects. |
| `GET /standings` | Every project with where it stands: its work items counted by status, its open defects, its live sessions and its last handoff, and the time of the answer. Added on 2026-12-08, with AP-18: [the pages](pages.md), "1. Projects", has what it answers. |
| `GET /addresses` | Every address the portal answers at, the pages among them, each with a line that says what it does. Added on 2026-12-09, with AP-243: [the pages](pages.md), "The page of pages and API (AP-243)", has what it answers. |
| `GET /help` | The help pages in their order, each with its name and its title. Added on 2026-12-11, with AP-288: [help pages](help-pages.md), "The addresses", has what it answers. |
| `GET /help/{page}` | One help page: its name, its title and its text, with the list of the help pages. Added with AP-288. |
| `GET /projects/{project}` | One project, with counts of its items by status. |
| `GET /projects/{project}/briefing` | The briefing a lead would get, without opening a session. Since AP-124 with `retrospective`, when one is due or under way, and since AP-126 with `suggestionsWatched`, the suggestions in effect. |
| `GET /projects/{project}/items` | Items, filtered by kind, status and text. The text filter was built on 2026-12-06, with AP-24: "Search" above. |
| `GET /projects/{project}/items/{item}` | One item: detail, notes, history, cost and time, its cause if it is a defect, and the defects it caused. |
| `GET /projects/{project}/sessions` | Sessions, live, ended and dead. Since AP-245 each with its cost and its working time, for the Sessions page: [the pages](pages.md), "The Sessions page (AP-245)". |
| `GET /projects/{project}/sessions/{session}` | One session: runs, claims, cost and time, and its handoff. Since AP-22, `claims` holds every claim it made, not only the one it holds now: [the pages](pages.md), "The Session page (AP-22)". |
| `GET /projects/{project}/handoffs` | Handoffs, newest first. |
| `GET /projects/{project}/search` | Text search over items, notes and handoffs. Built on 2026-12-06, with AP-24: "Search" above. |
| `GET /projects/{project}/totals` | Cost, time and defects, grouped by kind of work, model and effort. Since AP-37 and AP-44, also by agent, and the faults caught in review with who found them. |
| `GET /projects/{project}/events` | The log itself, from a given time. |
| `GET /projects/{project}/activity` | What the Activity page shows: the live sessions with their runs, the sessions found dead since the last handoff, and the feed. Added on 2026-12-05. Since AP-108, also whether Telegram is connected and on, and since AP-110 since when it is not reached. Since AP-40, also the work items under way, those finished today and how many are open. Since AP-119, also the questions that wait, the one that waited longest first, and on a started work item the question its session waits on. |
| `GET /projects/{project}/timeline` | The last 2, 5, 10 or 30 minutes of the live sessions: each one's runs, the 5 seconds in which each run reported, and what the session did. Added on 2026-12-07, with AP-174. Since AP-175, also each run's models and efforts, and since AP-176 each session's questions that wait or ended in those minutes, and since AP-256 `spending`, the money and the output tokens of the last 60 seconds, for the project and for each session ([the speedometer](speedometer.md)). [The timeline](timeline.md), "The `timeline` address", has it. |
| `GET /projects/{project}/slices` | The project's slices, in their order. Added on 2026-12-05, with AP-50. |
| `GET /projects/{project}/slices/{slice}` | One slice, with its history, its state and its work items, the time of the answer, and since AP-80 the epics its work items are in. Added on 2026-12-05, with AP-50. |
| `GET /projects/{project}/epics` | The project's epics, in the order of their numbers, each with its state and its counts. Added on 2026-12-05, with AP-78, and the state with AP-79. |
| `GET /projects/{project}/epics/{epic}` | One epic, with its history, since AP-79 its state and its work items, and since AP-80 the time of the answer and the slices its work items are in. Added on 2026-12-05, with AP-78. |
| `GET /projects/{project}/repository` | Where the portal has each branch, and the commits that are not pushed. Added on 2026-12-05, with AP-63. |
| `GET /projects/{project}/worktrees` | What the Worktrees page shows: the clone, each of its worktrees with the live sessions at work there, and the command that makes the clone known. Added with AP-226: [worktrees](worktrees.md), "The addresses". |
| `GET /projects/{project}/commits` | Every commit of the project, newest first, with its state. Added on 2026-12-05, with AP-63. |
| `GET /projects/{project}/retrospectives` | The project's retrospectives, in the order of their numbers, and since AP-124 whether one is due and why. Added on 2026-12-06, with AP-123: [the retrospective](retrospective.md), "The rules in full". Since AP-125, also its kinds of fault with their counts, and the findings under no kind, 200 at a time. Since AP-126, also its suggestions with their states and figures. Since AP-142, also each done retrospective's summary, its closing note. Since AP-248, a judged suggestion also has its figure as it stood when it was judged, and a withdrawn one has no figure now: [the retrospective](retrospective.md), "The figure as judged, in the answers and the agents' text (AP-248)". |
| `GET /projects/{project}/retrospectives/since-last` | The defects that got a cause and the work items finished since the last retrospective, each work item with its cost, working time and findings. Added on 2026-12-06, with AP-144: [the retrospective](retrospective.md), "The rules in full". |
| `GET /projects/{project}/retrospectives/periods` | The work finished before the first retrospective and after each one, one entry for each: how many work items, their money, working time, faults caught and faults the human found as sums, the defects they caused, and the retrospective with its own cost and its suggestions counted by state. Added on 2026-12-09, with AP-251: [the retrospective](retrospective.md), "The work after each retrospective: the address and the table (AP-251)". |
| `GET /projects/{project}/retrospectives/{retrospective}` | One retrospective: what it read in its period, the findings it sorted under each kind, its suggestions, the older suggestions it judged, and its history; the Retrospective page reads it. Added on 2026-12-07, with AP-154: [the retrospective](retrospective.md), "The Retrospective page (AP-154)". Since AP-248, each suggestion it judged has the figure of that judgement. |
| `GET /projects/{project}/questions` | Every question of the project, in the order of their numbers, each with its state, and since AP-182 with `sessionName` beside `session` when the session has a name. Added on 2026-12-06, with AP-115: [questions on Telegram](telegram-questions.md) has its rules. |
| `GET /projects/{project}/messages` | Every message the project's sessions told the human, in the order of their numbers, each with its session, its work item, its text and when it was told. Added on 2026-12-12, with AP-294: [a message from an agent](agent-messages.md) has its rules. |

### Writing

| Address | What it does |
| --- | --- |
| `POST /projects` | Creates a project. |
| `POST /projects/{project}/archive` | Archives a project. |
| `POST /projects/{project}/lead` | Opens a session and returns the briefing. |
| `POST /projects/{project}/order` | Puts the work items it names first in the open work. Built on 2026-12-06, with AP-26: "The order of open work" below. |
| `POST /projects/{project}/telegram` | Turns Telegram on or off for the project. Added on 2026-12-06, with AP-108: [Telegram](telegram.md), "The switch in the record, and its address (AP-108)", has its rules. |
| `POST /projects/{project}/questions` | Asks a question, while Telegram is on and connected. Added on 2026-12-06, with AP-115, as the next one. |
| `POST /projects/{project}/messages` | Records a message a session tells the human, which needs no answer. Added on 2026-12-12, with AP-294: [a message from an agent](agent-messages.md) has its rules. |
| `POST /projects/{project}/questions/{number}/answer` | Records the answer typed at the terminal. |
| `POST /projects/{project}/questions/{number}/answer-on-page` | Records the answer the human gave with a click on the Activity page, by no session and with no sign of life, as an answer on Telegram is. Added on 2026-12-08, with AP-119: [the Telegram page](telegram-page.md), "You open a waiting question on the Activity page and answer it (AP-119)". |
| `POST /projects/{project}/questions/{number}/wait` | Holds the request until the question is no longer open, or for two thirds of the silence limit, and records the sign of life of the question's session when the question is open. Added on 2026-12-06, with AP-116: [questions on Telegram](telegram-questions.md), "The answer wakes the session that asked (AP-116)". |
| `POST /projects/{project}/items` | Creates an item of any kind, a defect included. |
| `POST /projects/{project}/items/{item}/claim` | Claims the item for a session. |
| `POST /projects/{project}/items/{item}/release` | Ends the claim on the item. |
| `POST /projects/{project}/items/{item}/finish` | Marks the item done. Since AP-124 its answer says when a retrospective is due. |
| `POST /projects/{project}/items/{item}/edit` | Changes the title, description or kind. |
| `POST /projects/{project}/items/{item}/note` | Adds a note. |
| `POST /projects/{project}/items/{item}/finding` | Records a finding. Added on 2026-12-05, with AP-36. |
| `POST /projects/{project}/items/{item}/findings/{number}/reject` | Rejects a finding that was recorded as a fault. |
| `POST /projects/{project}/items/{item}/findings/{number}/withdraw` | Withdraws a finding that was recorded by mistake. |
| `POST /projects/{project}/items/{item}/cause` | Records or corrects a defect's cause. |
| `POST /projects/{project}/items/{item}/archive` | Archives the item. Built on 2026-12-06, with AP-27: "Archiving a work item" below. |
| `POST /projects/{project}/items/{item}/restore` | Brings an archived item back. Added on 2026-12-06, with AP-27. |
| `POST /projects/{project}/slices` | Creates a slice. Added on 2026-12-05, with AP-50, as the next two. |
| `POST /projects/{project}/slices/{slice}/edit` | Changes a slice's title or description. |
| `POST /projects/{project}/slices/{slice}/archive` and `.../restore` | Archives a slice, or brings it back. Added on 2026-12-08, with AP-99: [epics and slices](epics-and-slices.md), "Archiving an epic or a slice (AP-99)". |
| `POST /projects/{project}/slice-order` | Sets the order of the project's slices. |
| `POST /projects/{project}/epics` | Creates an epic. Added on 2026-12-05, with AP-78, as the next one. |
| `POST /projects/{project}/epics/{epic}/edit` | Changes an epic's title or description. |
| `POST /projects/{project}/epics/{epic}/archive` and `.../restore` | Archives an epic, or brings it back. Added with AP-99. |
| `POST /projects/{project}/items/{item}/place` | Places a work item in a slice or in an epic, moves it, or takes it out. Added on 2026-12-05, with AP-51, and the epic with AP-79. |
| `POST /projects/{project}/sessions/{session}/handing-off` | Records that the session's handoff has started. Added with AP-261. |
| `POST /projects/{project}/sessions/{session}/handoff` | Records the handoff and ends the session. |
| `POST /projects/{project}/sessions/{session}/tool-call` | Records the size of one call of an MCP tool. Added on 2026-12-05, with AP-7. |
| `POST /context` | Takes the share of a session's context used from the status line script of the machine, for the live session opened last with the Claude Code session id it names, and records it when it changes. Under no project. It is the one write that the log leaves out when it recorded nothing. Added on 2026-12-09, with AP-263: [how full a context is](human-and-context.md), "The context". |
| `POST /projects/{project}/repository` | Takes a state of the repository from the script, and records what is new in it. Added on 2026-12-05, with AP-63. |
| `POST /projects/{project}/clone` | Makes the clone's main folder known, after the worktree script's `list` has read it there. Added with AP-225: [worktrees](worktrees.md), "Where a clone is". |
| `POST /projects/{project}/worktrees/reports` | Records what the worktree script made, brought up to date or removed from the terminal. Added with AP-227: [worktrees](worktrees.md), "The addresses". |
| `POST /projects/{project}/worktrees` | Makes a worktree with the portal's own copy of the worktree script, and records it. Added with AP-229, as the next two: [worktrees](worktrees.md), "The addresses". |
| `POST /projects/{project}/worktrees/{name}/bring-up-to-date` | Brings a worktree up to date, and records it. |
| `POST /projects/{project}/worktrees/{name}/remove` | Removes a worktree and its branch, and records it. |
| `POST /projects/{project}/retrospectives` | Starts a retrospective, or takes over the one under way, for a session. Added on 2026-12-06, with AP-123. |
| `POST /projects/{project}/retrospectives/kinds` | Makes a kind of fault, for the session that holds the retrospective. Added on 2026-12-06, with AP-125. |
| `POST /projects/{project}/retrospectives/sort` | Sorts up to 200 findings into kinds of fault, all or none, for the session that holds the retrospective. Added on 2026-12-06, with AP-125. |
| `POST /projects/{project}/retrospectives/suggestions` | Makes a suggestion, for the session that holds the retrospective. Added on 2026-12-06, with AP-126. |
| `POST /projects/{project}/retrospectives/suggestions/{suggestion}/state` | Sets a suggestion's state: in effect with its commit, or helped or withdrawn with why. Added on 2026-12-06, with AP-126. |

### Settled while building

Settled on 2026-12-05, with the REST addresses of slice 1.

**Naming the session**

- **A write** names its session in the body, as `session`. `claim` and `finish` need it.
  Creating an item and adding a note take it or leave it: with it the session is recorded
  as who did it, without it an API caller is.
- **A read** may name its session in the query, as `?session=3`.
- **A handoff** names its session in the address.

**Signs of life**

- **Every call that names a session records a sign of life first,** reads and refused
  calls included. So a call that changes something adds a `session-seen` event too.
  The one exception is a state of the repository: its body may hold a `session`, which
  is not read. Added on 2026-12-05, with AP-63.
- **The waiting address names no session, and still records one sign of life:** that of
  the question's session, after the question is read, and only while it is open. Added
  on 2026-12-06, with AP-116.
- **A session that was taken for dead is told so.** The answer carries `cameBack`, on a
  refusal too. It holds the work item the session held and whether it got the claim back.
  It is empty when the session held nothing.
- **A call that names an ended session is refused,** a read included. A state of the
  repository is not: the `session` in its body is not read. Added on 2026-12-05, with
  AP-63.
- **A write whose body is malformed is refused before the sign of life:** a field is
  missing or of the wrong type, so the session is not yet known. What the record refuses
  comes after it, a section that is too long and a cause that does not fit included.
- **Reading a session by its address** is not a sign of life of it.

**Projects, work items and sessions**

- **A project's key** is 2 to 10 capital letters and digits, and starts with a letter.
- **A work item named in an address belongs to the project in it.** One from another
  project is answered as a work item that does not exist.
- **Creating a work item and claiming it in one step** is `POST .../items` with
  `claim: true` and the session. Both happen, or neither.
- **A defect is filed without a cause.** Its cause comes at its finish.
- **An item's history** is the events that name it, as the item or as the cause of a
  defect. Since AP-123, `retrospective-started` is left out: [the records](records.md),
  "The kinds of event". The two kinds of AP-125, `kind-created` and `findings-sorted`,
  and the two of AP-126, `suggestion-made` and `suggestion-state-set`, name no item, so
  no history has them.
- **A title is one line.** A line break in a title is refused with 400, wherever a title
  is taken: creating a work item, filing a defect, and an edit. Added on 2026-12-05,
  with AP-46.

**Answers**

- **Every answer is a JSON object.** A list sits under its name, such as `items`. Names
  are the record's own, and a time is written as ISO 8601 text in UTC.
- **A refusal** is `{ "refusal": "..." }`, with one line that says what is wrong and what
  to do next.

| Status | When |
| --- | --- |
| 200 | The call was done. |
| 400 | The input does not fit: a field is missing or wrong, a section is too long, or a cause is missing, not allowed or not valid. Since AP-115, a question's text or options, or an answer, that do not fit. |
| 403 | The request's host is not the portal's own. |
| 404 | The project, work item, session, slice, epic or, since AP-115, question does not exist, a cause that names no work item included. For a project, the answer lists the projects that exist. |
| 409 | A rule of the record refuses: the work item is held, done, not held or never claimed, since AP-25 held by no session at a release or not done at a `cause`, or since AP-27 archived, the session has ended, the project's key is taken, or a state of the repository names a commit the portal lacks and the state does not bring (added on 2026-12-05, with AP-63). Since AP-115, an answer to a question another session asked. |
| 415 | A write that is not JSON. |

**What each write takes and answers**

| Address | Body | Answer |
| --- | --- | --- |
| `POST /projects` | `key`, `name` | `project` |
| `POST .../lead` | `agent`, and `claudeCodeSessionId` if there is one. Since AP-224, `folder` if there is one: text that starts with `/`, with no line break. | `session`, the number, and `briefing` |
| `POST .../items` | `kind`, `title`, `description`, and `session` and `claim` if wanted. Since AP-179, `sessionName` with `claim`. | `item`, with its notes. Since AP-179, `sessionName` when the session has a name. |
| `POST .../items/{item}/claim` | `session`. Since AP-179, `sessionName` if wanted. | `item`, with its notes. Since AP-179, `sessionName` when the session has a name. |
| `POST .../items/{item}/finish` | `session`, and `closingNote` and `cause` if any | `item`, and since AP-124 `retrospectiveDue` when a retrospective is due |
| `POST .../items/{item}/edit` | Any of `title`, `description` and `kind`, at least one, and `session` if there is one | `item` |
| `POST .../items/{item}/note` | `text`, and `session` if there is one | `item`, with its notes |
| `POST .../items/{item}/release` | `session` if there is one; built with AP-25 | `item` |
| `POST .../items/{item}/cause` | `cause`, and `session` if there is one; built with AP-25 | `item` |
| `POST .../items/{item}/finding` | `foundBy`, `text`, one of `countsAgainst` and `rejected`, and `foundByRun`, `countsAgainstRun` and `session` if any | `item`, with its notes and its findings, and `finding`: the one it recorded. Since AP-56, one of the three: these two and `forLater`, the id of the work item a remark for later concerns, which gets a note. |
| `POST .../items/{item}/findings/{number}/reject` and `.../withdraw` | `session` if there is one | `item`, with its notes and its findings |
| `POST .../questions` | `session`, `text`, and `options` if any; added with AP-115 | `question`. Since AP-164 every question is recorded, with the Telegram switch on or off; until then `recorded`, with `because` when it was false |
| `POST .../messages` | `session`, `text`; added with AP-294 | `message` |
| `POST .../questions/{number}/answer` | `session`, `answer`; added with AP-115 | `recorded`, and `question`, which holds the answer that holds or why it was closed |
| `POST .../questions/{number}/answer-on-page` | `answer`, another key ignored; added with AP-119 | `recorded`, and `question`, which holds the answer that holds or why it was closed |
| `POST .../questions/{number}/wait` | `{}`; added with AP-116 | `question`, once it is no longer open or the hold ends |
| `POST .../sessions/{session}/handoff` | `done`, `left`, `learned`, `itemsDone`, `itemsLeft` | `handoff` |
| `POST .../sessions/{session}/tool-call` | `tool`, `inputBytes`, `resultBytes` | `overhead` |
| `POST .../repository` | `commits`, `branches`; added on 2026-12-05, with AP-63 | `branches` and `notPushed`, as `GET .../repository` |
| `POST .../worktrees/reports` | `what`, `made`, `brought-up-to-date` or `removed`, and the fields of that kind alone: `name` and `branch`, then `folder`, `head` and `steps` for `made`, `from`, `to` and `steps` for `brought-up-to-date`, `head` for `removed`; and `session` if there is one. Added with AP-227 | `report`: `what` and the fields as recorded, `where` as `terminal` among them |
| `POST .../worktrees` | `name`, one line of 1 to 100 characters with no NUL, which the script judges; `session` if there is one, and `where` as `page` when the page calls. Added with AP-229, as the next two | `worktree`, as `GET .../worktrees` has it, `steps`, `stepsOutput` when they failed, and `warning` when the script gave one |
| `POST .../worktrees/{name}/bring-up-to-date` | `session` if there is one, and `where` as `page` when the page calls | as making, and `from` and `to` |
| `POST .../worktrees/{name}/remove` | `session` if there is one, and `where` as `page` when the page calls | `removed`: `name`, `branch` and `head`, and `warning` when the script gave one |

`itemsDone` is a list of `item`, with `cause` for a defect. `itemsLeft` is a list of
`item` and `text`.

**Editing a work item**

Settled on 2026-12-05, with AP-41. The address was pulled forward from S4-02, so that the
descriptions of the open work items could be rewritten. The `manage` tool came with
S4-02: until then an edit was made through REST. Since AP-25, built on 2026-12-07, the tool does it: "The `manage` tool, a claim released and a cause recorded later (AP-25)" below.

*What the address takes*

- **The body names what changes:** any of `title`, `description` and `kind`, and at least
  one of them. What it does not name stays as it is.
- **A title is text of at least one character,** as at creation, a description is any
  text, the empty one included, and a kind is one of the three. Nothing is trimmed.
- **A field the address does not know is ignored,** as in every other address. A body
  that names none of the three is refused with 400, one that holds only unknown fields
  included.
- **A body that does not fit is refused before the sign of life,** as every malformed
  write is. So is a body that names none of the three.
- **`session` is taken or left,** as for a note: with it the session is recorded as who
  did it and the call is its sign of life, without it an API caller is.
- **A work item that does not exist** is refused with 404, as in every address of a work
  item.
- **A work item of any status can be edited,** a done one included, and one that another
  session holds, as a note can be added to it. An edit does not reopen a work item, and
  it changes no status, claim or note.

*What it records*

- **The event holds only what differs.** `item-edited` has the item and, of the three,
  the values that differ from the ones the work item has now. A value differs when it is
  not exactly the text the work item has. A value that is the same is left out.
- **An edit in which nothing differs adds no `item-edited` event.** It is answered with
  the work item, as any other edit, and is not a refusal. With a session named it is
  still that session's sign of life, and it is logged as a write.

*What an edit changes in what is read*

- **The work item has its newest values wherever it is shown or counted:** in the lists,
  the briefing, `look_up`, the pages, and the totals by kind of work. A finish judges the
  kind the work item has when it is finished, by a handoff too.
- **The time spent fixing defects goes by the kind a work item has now.** In the totals,
  `defectWorkingMs` and `defectsWorkedOn` count the work items that are defects at the
  time of the answer, with all the time worked on them. So the time on a task that was
  changed into a defect is time spent on a defect, and the other way round.
- **The feed and the history tell what happened,** so they are not rewritten: a creation
  reads by the kind the work item was created with. A task that was later changed into a
  defect still reads "created", not "filed the defect".
- **Only a defect has a cause.** When an edit changes a defect into another kind, its
  cause is cleared: the work item counts against no work item, is not among the defects
  its cause item caused, and has no time it lived. An edit that does not change the kind
  leaves the cause.
- **The cause is cleared, not hidden.** A work item changed back into a defect has no
  cause, until one is recorded again. Nothing records a cause on a done work item before
  the `cause` address of S4-02, so until then it stays unknown. Since AP-25 that address
  records one.
- **The `cause-recorded` event stays in the log,** and in the history of the work item
  and of its cause item.
- **Only the edited work item loses its cause.** A defect that caused another defect
  stays that one's cause when it changes kind, and a work item changed into a defect
  keeps the defects it caused.
- **A work item changed into a defect** has no cause until one is recorded. When it was
  found is still when it was created, so the totals of a period count it as found when
  its creation is in the period.
- **A reading that has an edit without its work item's creation leaves the edit out.**
  The totals of a period read only the period's events for the defects found, and a work
  item created before the period is none of them, whatever an edit in the period makes
  of it.

*Where an edit is shown*

- **`history` on a work item's address has the event as it was recorded,** with the new
  values. The Item page's History leaves the values out. Since AP-60, an event that
  names a slice or an epic has its title now in `details` too.
- **The feed has an entry for an edit,** with what it changed and without the values:
  "The `activity` address" below, and [the pages](pages.md), "Settled while building the
  Item page".

**What each read answers**

| Address | Answer |
| --- | --- |
| `GET /projects` | `projects` |
| `GET /projects/{project}` | `project`, and `counts` with `open`, `started` and `done`, and since AP-27 `archived`, and what the Project page shows: "A project in answers" below |
| `GET .../briefing` | `briefing` |
| `GET .../items` | `items`. Narrowed with `?kind=` and `?status=`. |
| `GET .../items/{item}` | `asOf`, `item`, `notes`, `findings`, `rework`, `claims`, `history`, `defectsCaused`, `runs`, `time`, `commits`, `slice` and `epic` when it is in one, each with `number` and `title`, and `cause` when it has one: the whole work item that caused it. `commits` was added on 2026-12-05, with AP-64: "The repository and its commits" below. |
| `GET .../sessions` | `sessions`, by number; since AP-245 `asOf` and `project`, and each session with `usage`, `time` and, when a run of it reported, `lastReportAt` |
| `GET .../sessions/{session}` | `session`, `runs`, `unassigned`, `time` and `overhead`, with `item` when it holds one now and `handoff` when it has handed off; since AP-22, `claims` and `asOf` |
| `GET .../handoffs` | `handoffs`, newest first |
| `GET .../events` | `events`, oldest first. All of them, or `?from=` a time. |
| `GET .../repository` | `branches` and `notPushed`: "The repository and its commits" below. Added on 2026-12-05, with AP-63. |
| `GET .../commits` | `commits`, newest first: "The repository and its commits" below. Added on 2026-12-05, with AP-63. |

**Runs and usage in answers**

Added on 2026-12-05, with AP-5. [Capture](capture.md) says how runs and usage are worked
out.

- **A run** is `startedAt`, `usage`, and `lastReportAt`, `lastToolRun` and `finishedAt`
  when it has them. `lastToolRun` is the `tool` and `madeAt`, when it ended. A sub-agent's run also has `subAgentId`, and `subAgentType` once it is known.
  Since AP-158, a sub-agent's run at work again after its end has `startedAgainAt`:
  "A sub-agent at work again after its end" in [capture](capture.md).
  The main run has neither.
- **`usage` is a list of totals,** one for each model and effort: `model`, `effort` when
  there is one, `requests`, `inputTokens`, `outputTokens`, `cacheReadTokens`,
  `cacheCreationTokens` and `costUsd`.
- **On a session,** `runs` is the main run and then each sub-agent's run, with all their
  usage. `unassigned` is the totals of the session's usage that belongs to no work item.
- **On a work item,** `runs` is the runs that worked on it, each with its `session` and
  with only its usage on this work item.

**A project in answers**

Added on 2026-12-05, with AP-19, for the Project page. `GET /projects/{project}` also
answers:

- **`asOf`,** the time of the answer.
- **`sessions`,** the live sessions, oldest first: each is `session`, with `item` and
  `heldSince` when it holds a work item. It is what `activity` answers, without the runs,
  since AP-102 without the session's `slice` and `epic`, since AP-262 without its
  `humanSpokeAt`, and since AP-263 without its `context`.
- **`deadSessions`** and **`lastHandoff`,** as in the briefing. `lastHandoff` is left out
  while there is none. A dead session's `item` is the briefing's short form, `id`, `kind`
  and `title`, while a live session's is the whole work item, as on `activity`.
- **`startedItems`,** every started work item: `id`, `kind` and `title`, and `heldBy`,
  the session's number, when a session holds it.
- **`slices`,** added on 2026-12-05 with AP-52: the project's slices in their order, each
  with `number`, `title`, `state` and `counts`. Each item of `startedItems`, `openItems`
  and `recentlyDone` has `slice`, the number, when the work item is in one.
  `GET /projects/{project}/slices/{slice}` has `asOf`.
  [Epics and slices](epics-and-slices.md) has the rules.
- **`epics`,** added on 2026-12-05 with AP-80: the project's epics in the order of their
  numbers, each with `number`, `title`, `state` and `counts`. The items of the three
  lists name no epic. `GET /projects/{project}/epics/{epic}` has `asOf` and `slices`,
  and `GET /projects/{project}/slices/{slice}` has `epics`.
  [Epics and slices](epics-and-slices.md), "The pages that show epics (AP-80)", has the
  rules.
- **`openItems`,** every open work item, in the order of the briefing and not cut short:
  `id`, `kind` and `title`.
- **`recentlyDone`,** the last ten work items marked done, newest first: `id`, `kind`,
  `title` and `doneAt`. They are in the reverse of the order the log recorded them
  done, so two marked done at one moment, such as by one handoff, are in the reverse of
  the order they were named.
- **`recentSessions`,** the last twenty sessions, newest first by number: each is
  `session`, `usage`, the totals by model and effort of all its runs, and `time`, as on
  a session's own address, and `lastReportAt`, the time of the last report of any of
  its runs, left out when none of them reported. Every session has its main run, so
  that is how a session without telemetry is told.
- **`commitsNotPushed`,** added on 2026-12-05 with AP-64: `count`, how many commits of
  the project are not pushed, each counted once, and `branches`, each branch of the
  clone that has at least one of them, with `name` and `count`, in the order of their
  names. It is left out while the portal has no commit of the project. With commits and
  none of them not pushed, `count` is 0 and `branches` is empty. `GET /projects` does
  not answer it.

**Claims in answers**

Added on 2026-12-05, with AP-21, for the Item page.

- **A work item** has `asOf`, the time of the answer, and `claims`: the claims it was
  held under, oldest first by when they began. Each is `session`, `beganAt`, and
  `endedAt` once it has ended, and since AP-179 `sessionName` when its session has a
  name. Since AP-181 the answers that the pages read give a session's name beside its
  number in more places: [session names](session-names.md), "The pages write a session
  with its name (AP-181)", "Through REST", has each. The work item goes without saying and is left out, as
  the session is from a run on a session.
- **A claim ends** as the record ends it: when the work item is finished, when its
  session claims another work item or hands off, and, for a session found dead, at the
  session's last sign of life. Since AP-25 also when it is released, at the time of the
  release.
- **A session that comes back and gets the work item back** has a new claim from then
  on. The one before stays ended.

**Time in answers**

Added on 2026-12-05, with AP-6. A length of time is a whole number of milliseconds, in a
name that ends in `Ms`.

- **A run** has `workingMs`. On a work item it is only the run's working time inside the
  claims on that work item.
- **A work item** has `time`: `workingMs`, `waitingMs`, and `elapsedMs` once it is done.
  A defect's `time` also has `livedMs` when its cause is a work item that was marked done
  before the defect was created: the time from the one to the other. A defect with no
  cause item has none, and neither has one created before its cause was marked done. One
  created at the very moment its cause was marked done has a `livedMs` of 0.
  Added on 2026-12-05, with AP-21.
- **A session** has `time`: `workingMs`, `waitingMs` and `unassignedWorkingMs`.

**Findings and rework in answers**

Added on 2026-12-05, with AP-36 and AP-43. [Review findings](review-findings.md) says how
each is worked out.

- **A finding** is `number`, `at`, `actor`, `foundBy`, `text`, and `countsAgainst` or
  `rejected: true`, with `foundByRun` and `countsAgainstRun` when it named them.
  Since AP-56, `forLater` in place of both, for a finding for later.
- **On a work item's own address** a finding also has the model of each side that has
  one: `foundByModel`, `foundByEffort`, `countsAgainstModel`, `countsAgainstEffort`, and
  `foundByMixed: true` or `countsAgainstMixed: true` for a mixed side.
- **A work item** has `rework`: `usage`, the totals by model and effort as on a run, and
  `workingMs`. With no rework, `usage` is empty and `workingMs` is 0. It is a floor:
  what the sub-agents that were sent back spent after a fault.

**The portal's own overhead in answers**

Added on 2026-12-05, with AP-7. [Capture](capture.md) says how it is worked out.

- **A session** has `overhead`: `calls`, `inputBytes`, `resultBytes`, `estimatedTokens`,
  and `estimatedShare` when the session has usage. The share is a number from 0 up, where
  1 is all of the session's tokens.
- **Each MCP tool records its own call** with `POST .../sessions/{session}/tool-call`,
  once it has its answer. The sizes are whole numbers, 0 or more.
- **That write is not a sign of life, and is not refused for an ended session,** unlike
  every other call that names one: the tool's own call came first, and the handoff's own
  call is recorded after the handoff. It answers 404 for a session that does not exist.
- **A measure that is refused or fails changes nothing in the tool's answer.** A fault is
  logged in a line of its own, after the call's line, such as
  `tool AP claim, session 4: not measured: ...` with the error and where it came from.

**The `totals` address**

Added on 2026-12-05, with AP-8. It answers what the Quality page of
[the pages](pages.md) shows. AP-8 builds the period, the headline numbers and the rows by
kind of work, model and effort. The rows for sub-agents and for defects come with AP-37,
in the block "The `totals` address: agents and defects (AP-37)" below, the faults
caught in review, their finders and the rework with AP-44, in
[review findings](review-findings.md), "The figures on `totals`, exactly (AP-44)", and
the weekly trends with AP-38, in the block "The `totals` address: weeks (AP-38)" below.

- **The period:** `GET .../totals` answers for everything. `?days=7` and `?days=30`
  answer for the last 7 or 30 days, counted as that many times 24 hours back from the
  answer. Any other value is refused with 400.
- **The answer** is `to`, the time of the answer, and `from` when the period has a start,
  then `usage`, `unassigned`, `time`, `itemsDone`, `defectsFound`, `defectsWorkedOn`,
  `overhead` and `rows`. What happened at the very time of `from` is in the period.
  Since AP-37, `agents` and `defects` come after `rows`: "The `totals` address: agents
  and defects (AP-37)" below. Since AP-44, `faultsCaught`, `findingsRejected` and
  `rework` come after `overhead`, and `faultsBy` and `finders` after `defects`:
  [review findings](review-findings.md), "The figures on `totals`, exactly (AP-44)".
  Since AP-38, `weeks` is the last key: "The `totals` address: weeks (AP-38)" below.
  Since AP-55, `faultsByItem` stands between `finders` and `weeks`:
  [review findings](review-findings.md), "Faults by work item (AP-55)".
- **Each headline figure falls in the period by its own time:**
  - `usage` is the totals by model and effort of the model requests made in the period,
    by every session of the project. `unassigned` is the part of it that belongs to no
    work item.
  - `time` is cut to the period: `workingMs`, the working time of each session, added up
    over the sessions; `waitingMs`, the waiting inside all the claims;
    `unassignedWorkingMs`, the working time outside any claim; and `defectWorkingMs`, the
    working time inside the claims on work items of kind defect.
  - `itemsDone` counts the work items marked done in the period.
  - `defectsFound` counts the defects filed in the period, done or not.
  - `defectsWorkedOn` counts the defects with working time inside a claim in the period.
  - `overhead` is as on a session, for the calls recorded in the period. Its share is over
    the tokens of `usage`.
- **The share of time spent fixing defects** is `defectWorkingMs` over the working time
  inside claims, which is `workingMs` minus `unassignedWorkingMs`. It is a share of
  working time: waiting is left out. Its count is `defectsWorkedOn`.
- **`rows` covers the work items marked done in the period,** each with its whole cost and
  time, whenever they were spent. So the rows of a short period do not add up to its
  headline figures.
- **A work item's row** is its kind, and a model and an effort from the main runs' usage
  on it. Sub-agents' usage does not choose the row. The model is the one that spent the
  most tokens on it, of all four kinds, as [the pages](pages.md) say. The effort is the
  one that model spent the most tokens at. On a tie, the one whose first request on the
  work item was made earlier.
- **A work item is mixed** when main runs of more than one model have usage on it. Several
  efforts of one model do not make it mixed.
- **A work item with no usage of a main run** is in a row with no model.
- **A row** is `kind`, `model` and `effort` when it has them, `itemsDone`, `mixedItems`,
  the four kinds of tokens and `costUsd` of all the usage on its work items, sub-agents
  included, the sums `workingMs`, `waitingMs` and `elapsedMs` of their time, and
  `defectsCaused`: the defects, filed at any time and done or not, whose cause is one of
  its work items. Since AP-27: no archived defect has a cause yet, as "Archiving a work
  item" below says.
- **The rows are ordered** by kind, as feature, defect, task, and within a kind as their
  first work item was created.
- **A work item's kind** is the one it has at the time of the answer. Whether an archived
  work item still counts is settled with the archive addresses, S4-04. Settled with
  AP-27, on 2026-12-06: an archived defect is not among `defectsFound`, and what was
  spent on an archived work item stays in every figure of usage and of time.
  "Archiving a work item" below.
- **The log is read once for an answer,** not once for each work item or session.

**The `totals` address: agents and defects (AP-37)**

Added on 2026-12-06, with AP-37. `GET .../totals` takes what it took and refuses what it
refused, and still answers 200. Its answer gains two lists after `rows`: `agents`, the rows of "Sub-agents" on
the Quality page of [the pages](pages.md), and `defects`, the rows of "Defects". Both
are in every answer, and a list with no row is empty. No page showed them until the
Quality page, AP-20, which shows both since 2026-12-06: [the pages](pages.md), "The
Quality page, exactly".

*`agents`: what the main agent and each type of sub-agent spent*

- **A run** is a session's main run, or one sub-agent's run in one session, as "Runs and
  usage in answers" above has them. A sub-agent's id is its own within its session, so
  the same id in two sessions is two runs.
- **Each run is in one row.** A row holds the runs of one agent, one model and one
  effort. The agent is one of three: the main agent, for the main run of any session; a
  type of sub-agent, for the runs whose `subAgentType` is that text, compared exactly; or
  no type, for the sub-agents' runs whose type is not known.
- **A run's model and effort** are chosen from all the run's usage up to the time of the
  answer, not cut to the period, and on whichever work item or none: the model that
  spent the most tokens, of all four kinds, and the effort that model spent the most
  tokens at. On a tie, the one whose first request in the run was made earlier, and
  when those were made at the same moment, the one whose first request the log recorded
  first. It is the choice of a work item's row above, made on one run's usage, and a tie
  between two efforts is settled the same way. Requests with no effort count together as one more
  effort in that choice: when they spent the most tokens of the chosen model, the run
  has no effort. A run with no usage has no model and no effort.
- **A run is in the period** when a model request of its was made in the period, or when
  its working time in the period is more than 0. A run that is not in the period is in
  no row and is counted nowhere in `agents`. So the main run of a session that sent no
  report is in no row, of everything too.
- **A run's working time in the period** is the time its own model requests and tool
  runs were under way, as the `workingMs` of a run on a session's address, cut to the
  period: what was under way at `from` counts from `from` on.
- **A row** is:
  - `main: true` for the main agent, or `subAgentType` for a type of sub-agent. The row
    of the sub-agents with no type has neither. No row has both;
  - `model`, and `effort`, when its runs have them;
  - `runs`, how many of its runs are in the period;
  - `inputTokens`, `outputTokens`, `cacheReadTokens`, `cacheCreationTokens` and
    `costUsd`: all the usage that its runs made in the period, the requests of another
    model than the row's included;
  - `workingMs`, the working time in the period of each of its runs, added up;
  - `workingShare` and `costShare`, as below.
- **The tokens and the money of the rows add up to the headline.** Each kind of tokens,
  added over the rows, is exactly that kind added over the totals of `usage`. `costUsd`
  is the same up to the rounding of a floating-point sum: the rows add the requests up
  by run, and `usage` by model and effort. Every model request of the period belongs to
  one run, and so to one row.
- **The working time of the rows does not add up to the headline.** Two runs at work at
  the same moment each count that moment, and `time.workingMs` counts it once for their
  session. A request or a tool run that was under way when its session took the lead,
  of the main run or of a sub-agent's, counts whole in the row, and only from the lead
  on in the session's working time.
- **`workingShare`** is the row's `workingMs` over the `workingMs` of all the rows added
  up. **`costShare`** is the row's `costUsd` over the `costUsd` of all the rows added up.
  Each is a number from 0 to 1, not rounded, where 1 is the whole. When the sum a share
  divides by is 0, no row has that share: with working time and no money, every row has
  `workingShare` and none has `costShare`, and the other way round.
- **The rows are ordered** by agent: the main agent first, then the types of sub-agent
  in the order of their text, then the sub-agents with no type. Rows of one agent are
  ordered by model, and rows of one agent and model by effort. A row with no model comes
  before the rows with one, and a row with no effort before those with one. Text is
  ordered by the codes of its characters, as JavaScript's `<` orders two strings, so
  `Explore` comes before `developer`.
- **A sub-agent whose type is the text `main`** is a type of sub-agent as any other: its
  row has `subAgentType` and no `main`.
- **What was spent on an archived work item stays in the rows,** as it stays in `usage`.
  "Archiving a work item" below has the rule, from AP-27.
- **Known limit:** when the main agent waits inside an Agent tool run for a sub-agent
  that does not run in the background, that time is working time of the main run and of
  the sub-agent's run. In this build's record up to 2026-12-06 it did not happen: each
  of the 130 Agent tool runs ended within 10 seconds.

*`defects`: one row for each defect found*

- **The rows are the defects that `defectsFound` counts,** one row for each: the work
  items that are defects at the time of the answer and were created in the period, done
  or not. So `defects` has as many rows as `defectsFound` says. An archived defect has no
  row, since AP-27 takes it out of `defectsFound`, and has its row again once it is
  brought back.
- **A cause item that is archived is still named:** the row keeps `cause`, `causeTitle`
  and the cause's model, as "Archiving a work item" below lets a defect's cause name an
  archived work item.
- **A row** is:
  - `id`, `title` and `status`, as the work item has them at the time of the answer;
  - `foundAt`, the time the work item was created, also for one that was created as
    another kind and changed into a defect;
  - `time`, as on the work item's own address and not cut to the period: `workingMs`,
    `waitingMs`, `elapsedMs` once it is done, and `livedMs` when it has one;
  - `cause`, the id of the work item that caused it, and `causeTitle`, that work item's
    title as it is now, when it has a cause. A defect has none while its cause is not
    recorded, and when it was finished with the cause "unknown", which records nothing;
  - `causeModel` and `causeEffort`, when the cause has them, and `causeMixed: true` when
    the cause is mixed.
- **The cause's model and effort** are chosen as for a work item's row above, whether
  the cause item is done or not: from the main runs' usage on the cause item, up to the
  time of the answer and not cut to the period. Nothing is looked up in the `rows` of
  the answer, which hold only the work items done in the period. The cause is mixed when
  main runs of more than one model have usage on it. A cause item with no usage of a
  main run has no model and no effort, and is not mixed. A defect with no cause has none
  of `cause`, `causeTitle`, `causeModel`, `causeEffort` and `causeMixed`.
- **How long a defect lived** is `time.livedMs`. **How long its fix took** is read from
  `time`: `workingMs` is the working time inside the claims on the defect, and
  `elapsedMs` the time from when it was found to when it was marked done. The page of
  AP-20 chooses which it shows: it shows both.
- **The rows are ordered** as the defects were created, oldest first. Two created at one
  moment are in the order the log recorded them.

*Tests of the record (AP-37)*

They are in two new files, `test/record/agent-rows.test.ts` and
`test/record/defect-rows.test.ts`. Each has the helpers of `test/record/totals.test.ts`
copied in: `recordWithSessions`, `create`, `modelRequest`, `claimWork` and `finishWork`.
A sub-agent's request is `modelRequest` with `subAgentId` and `subAgentType` passed in
its last argument. Those helpers lack three things, which the new files write
themselves: a tool run, which is a report of kind `tool-run`; the report of a
sub-agent's end, of kind `sub-agent-finished`; a second project, made with
`record.projects.create`, with a work item of its own and a session opened under a third
Claude Code session id, since a report goes to the session opened last under its id, in
whichever project; and an edit of a work item, made with `record.workItems.edit`. A work item is archived with
`record.archive.archiveWorkItem` and brought back with `record.archive.restoreWorkItem`,
since AP-27.

For `agents`:

- no report at all: no row, though each session has its main run;
- one request of a main run: one row, with `main`, its model, its effort, `runs` of 1,
  its tokens, its money and its working time;
- one request of a sub-agent: a row with `subAgentType` and no `main`;
- two runs of one type, model and effort, in one session: one row with `runs` of 2 and
  their sums; and two requests of one run: `runs` of 1;
- the same sub-agent id in two sessions: `runs` of 2;
- the main runs of two sessions on one model and effort: one row with `runs` of 2;
- one type on two models: two rows; and one type and model at two efforts: two rows;
- a run with requests of two models: one row, of the model with more tokens, with the
  spend of both; and on a tie, of the model whose first request was made earlier;
- a run's effort: the one its model spent the most tokens at; on a tie, the one whose
  first request was made earlier; and none when the requests with no effort spent the
  most;
- a tie between two models, and one between two efforts, whose first requests were made
  at the same moment: the one the log recorded first;
- a sub-agent whose id is the text `undefined`: its working time is in its own row, and
  not in the main agent's;
- a sub-agent with no type: a row with neither `main` nor `subAgentType`;
- a sub-agent whose type comes on a later report than its first: the row of that type;
- a sub-agent with only the report of its end: no row;
- the types `Explore` and `explore`: two rows;
- a sub-agent of the type `main`: a row with `subAgentType`, apart from the main agent's;
- a run with a tool run and no request: a row with no model, with tokens and money of
  0, with its working time, and with no `costShare`;
- the period: a request made before it is not in the spend; a run with nothing in it is
  in no row; a request made at the very time of `from` is in; work under way at `from`
  counts from `from`; a run with a tool run in the period and its requests before it
  has a row with money of 0; and a run's model is chosen from its usage before the
  period too;
- the tokens of each kind and the money of the rows add up to those of `usage`;
- two sub-agents at work at the same moment: each row has its own time, and their sum
  is more than `time.workingMs`;
- a request under way when its session took the lead, of the main run and of a
  sub-agent's: whole in the row, and from the lead on in `time.workingMs`;
- the shares: 0.25 and 0.75 of the working time and of the money; no `costShare` in any
  row when no row has money, and `workingShare` still there; and the mirror;
- the order: main first, `Explore` before `developer`, no type last; no model before a
  model, no effort before an effort;
- another project's runs are in no row of this one;
- what was spent on an archived work item is in its run's row.

For `defects`:

- no defect: no row;
- an open defect: `id`, `title`, `status`, `foundAt` and `time`, and none of the five
  keys of the cause; and a started defect: its status, and its time so far;
- a defect done with a cause: `cause`, `causeTitle`, `causeModel` and `causeEffort`, and
  `time.elapsedMs` and `time.livedMs`;
- a defect done with the cause "unknown": none of the five keys of the cause;
- a cause with no usage of a main run, though a sub-agent worked on it: `cause` and
  `causeTitle` only;
- a cause that main runs of two models worked on: `causeMixed`, and the model with more
  tokens; and a cause that a main run and a sub-agent on another model worked on: not
  mixed, under the main run's model;
- the title of a defect and of its cause after an edit: the newest;
- a task changed into a defect: a row, found when it was created; a defect changed into
  a task: no row;
- the period: a defect created before it has no row, though it was fixed in it; one
  created at the very time of `from` has one; and a defect found in it, whose cause
  was created and done before it, keeps `cause`, `causeTitle`, the cause's model and
  how long it lived;
- two defects: oldest first; and two created at one moment in the order of the log;
- as many rows as `defectsFound`, for everything and for a period;
- another project's defect is in no row of this one;
- an archived defect has no row, and has one again once it is brought back;
- a defect whose cause item is archived keeps `cause`, `causeTitle` and the cause's
  model.

For the address, in `test/api/totals.test.ts`: the answer has `agents` and `defects`,
empty for a project with no work, and with one row each for a project with a request
and a defect. No test there compares the whole answer, so none breaks with the two keys.

One older test breaks with them: in `test/record/totals.test.ts`, the test that compares
the whole answer of a project with no work gains `agents: []` and `defects: []`.

**The `totals` address: weeks (AP-38)**

Added on 2026-12-06, with AP-38. `GET .../totals` takes what it took and refuses what it
refused, and still answers 200. Its answer gains `weeks`, the bars of "Trends" on the
Quality page of [the pages](pages.md): a list with one entry for each week, oldest
first. It is in every answer, has at least one entry, and is the last key, after
`finders`, and since AP-55 after `faultsByItem`. No page showed it until the Quality page, AP-20, which shows it since
2026-12-06 as its section "Trends".

*What a week is*

- **A week starts at the first moment of a Monday,** in the portal's time zone, and ends
  at the first moment of the next Monday. Its start is in it, and its end is not. The
  human chose Monday and the machine's clock on 2026-12-06.
- **The portal's time zone** is that of the machine it runs on, read once when the
  portal starts, as `Temporal.Now.timeZoneId()`: the zone the pages show their times
  in.
- **The record takes the zone with its clock.** The clock that `assembleRecord` is given
  has `now`, and may have `timeZone`, the id of a time zone, such as `Europe/Lisbon`. A
  clock with no `timeZone` is in `UTC`, as every clock of the tests before AP-38 is.
- **The pages and the log lines keep the time zone they are given,** `timeZone` of what
  `assembleApp` takes: it is not taken from the record's clock. When the portal starts,
  it reads the machine's zone once and gives that one text to both, the record's clock
  and `assembleApp`, so the two cannot differ on a running portal.
- **A week in which the clocks change** is 167 or 169 hours long. The first moment of a
  Monday is where that day starts in the zone.
- **The answer does not name the zone.** A week's `startsAt` is a moment, written as
  every time of the answer is.

*Which weeks are listed*

- **From the week that holds the start of what is read, to the week that holds `to`,**
  the time of the answer, with every week between them, one with nothing in it too.
- **The start of what is read** is the time the project was created, the time of its
  `project-created` event, or `from` when the period has a start and that is later. So
  no week from before the project existed is listed: the last 30 days of a project two
  days old have one or two entries.
- **Nothing is dated before the project was created.** A report made before its session
  took the lead is dropped, and no session takes the lead before its project is there.

*An entry*

- **`startsAt`,** the first moment of the week's Monday. It is that moment also for the
  first entry of a period, whose `from` is later in that week.
- **`inputTokens`, `outputTokens`, `cacheReadTokens`, `cacheCreationTokens` and
  `costUsd`:** the model requests made in the week, by every session of the project, as
  the headline `usage` adds them up.
- **`workingMs`:** the working time of each session inside the week, added up over the
  sessions, as `time.workingMs`. Work under way across a start of a week is cut there:
  each part is in its own week. A session's work counts from its lead on in every
  week, also in a week in which only one of its sub-agents worked.
- **`waitingMs`:** the waiting inside the claims, inside the week, as `time.waitingMs`.
  A claim that runs across a start of a week is cut there too.
- **`defectsFound`:** the defects created in the week, as the headline `defectsFound`
  counts them: the work items that are defects at the time of the answer, and no
  archived one.
- **`faultsCaught`:** the faults recorded in the week, as the headline `faultsCaught`
  counts them: no rejected finding and no withdrawn one.
- **Every figure is there in every entry,** 0 when it counts nothing.
- **Nothing else has a figure for each week:** not the work items done, the time not
  assigned, the time on defects, the portal's own share, the findings rejected or the
  rework.

*The edges*

- **The first entry holds nothing from before `from`,** though its week starts earlier.
- **What is dated after `to` is in the last entry:** a model request whose report
  carries a later time than the answer, and the part of work under way that runs past
  it. The headline counts both, with no end, so the weeks do too.
- **The weeks add up to the headline.** Each kind of tokens, `defectsFound` and
  `faultsCaught`, added over the entries, are exactly the headline's. `costUsd` is the
  same up to the rounding of a floating-point sum. `workingMs` and `waitingMs` are the
  same up to the rounding of a length of time to whole milliseconds, which is done once
  for each session and week: with times on whole milliseconds they are exactly the
  same.
- **The log is still read once for an answer.** How the code goes through what it read
  is not part of the rule.

*Tests of the record (AP-38)*

They are in a new file, `test/record/weeks.test.ts`. Its record is assembled with a
clock that has `timeZone` where a test needs one, and its times are written as texts of
moments, since the helpers of `test/record/totals.test.ts` count in minutes after one
noon. That noon, 2026-12-04T12:00:00Z, is a Friday: its week starts on Monday
2026-11-30 and the next on Monday 2026-12-07.

- a project with nothing: one entry, the week the project was created in, with its
  `startsAt` and every figure at 0;
- a request: its four kinds of tokens and its money are in the entry of the week it was
  made in;
- requests in a first and a third week: three entries, the middle one with every figure
  at 0;
- a project created in one week whose first request is made in the next: two entries,
  the first with every figure at 0;
- a request made at the very start of a week is in that week, and so are a defect
  created and a fault recorded at that moment;
- a clock in `America/Sao_Paulo`: the weeks start at 03:00 UTC on Monday, and a request
  made at 01:00 UTC on a Monday is in the week before;
- a clock in `Europe/Lisbon`, over the end of summer time on 2026-10-25: the two weeks
  start at 2026-10-18T23:00:00Z and at 2026-10-26T00:00:00Z;
- a request under way across a start of a week: its working time is cut there, and its
  tokens are in the week it was made in;
- a claim across a start of a week: its waiting is cut there;
- two sessions at work in one week: their working times are added;
- defects created in two weeks: one in each entry; an archived defect is in none; and a
  task changed into a defect is in the week it was created in;
- faults recorded in two weeks: one in each entry; and a rejected finding and a
  withdrawn one are in none;
- a period whose `from` is in the middle of a week: the first entry has the `startsAt`
  of that week's Monday, a request of that week from before `from` is not in it, and no
  earlier week is listed;
- the same first week, for the other figures: of work under way and of a claim across
  `from`, only the working time and the waiting from `from` on; and a defect created
  and a fault recorded in that week before `from` are not in it;
- a period that starts before the project was created: no week from before the
  project's first is listed;
- a sub-agent's request is in the week it was made in;
- what was spent on a work item that was archived after it stays in its week;
- a claim in a week in which its session has no work: its waiting is in that week;
- a sub-agent's work in a week in which the main agent has none: it is cut at the
  session's lead, as the headline cuts it, and the weeks add up to the headline;
- a request dated after the answer, in a later week: it is in the last entry, and no
  week after that of `to` is listed;
- over three weeks with requests, work, claims, defects and faults: the entries add up
  to the headline, figure by figure;
- another project, created in a later week than this one: its requests and defects are
  in no entry of this one, and its own weeks start with the week it was created in.

For the address, in `test/api/totals.test.ts`: `weeks` is the last key of the answer;
for a project with a request, its entry has `startsAt` as the text of a moment and each
figure; with `?days=7` a request from before the seven days is in no entry; and a
record assembled with a clock in a zone answers the weeks of that zone.

Four older tests break with `weeks`. In `test/record/totals.test.ts`, the test that
compares the whole answer of a project with no work gains `weeks`, with its one entry.
In `test/api/totals.test.ts`, the two tests that read the whole order of the answer's
keys gain `weeks` at the end, and the test "the totals answer with a row for the main
agent and a row for the defect, after the rows" reads `rows`, `agents` and `defects` by
their place from the end, which moves by one.

**The `activity` address**

Added on 2026-12-05, with AP-32. `GET .../activity` answers what the Activity page
shows:

- **`asOf`:** the time of the answer.
- **`sessions`:** the live sessions, oldest first. Each is the `session`, its `runs` as
  on a session's own address, and, when it holds a work item, the whole `item` and
  `heldSince`. Since AP-102, also `slice` and `epic`: "Where an entry's work item is"
  below. Since AP-262, also `humanSpokeAt`, when it is known: the moment the human last
  spoke to the session, as [when the human last spoke](human-and-context.md) has it.
  Since AP-263, also `context`, with the `tokens` in the session's context and the
  `share` of it used, each when it is known: the same doc, "The context".
- **`deadSessions`:** the sessions found dead since the last handoff, as the briefing
  has them.
- **`telegram`:** since AP-108, whether the portal is connected to Telegram and whether
  the project's switch is on: `connected`, `on`, and `bot` when connected. Since AP-107
  also `onSince`, the time it was turned on, while it is on. Since AP-110 also
  `notReachedSince`, while it is connected and on and the last try to send failed.
  [Telegram](telegram.md), "The Activity answer", has it.
- **`work`:** since AP-40, the Activity page as a live dashboard, the work items under
  way, those finished today and how many are open: "What `activity` says of the work"
  below.
- **`feed`:** at most 50 entries, newest first. Each is `at`, `what`, and those of
  `session`, `item`, `cause`, `changed`, `subAgentId` and `subAgentType` that apply,
  and since AP-26 `items`, and since AP-128 `findingCount` and `kindCount`, and since AP-142 `suggestion`, `state` and
  `why`.
  Since AP-93, the feed's lines name their work item, also those of `text`, `done`,
  `foundBy` and `countsAgainst` that apply, and `items` on a commit's entry too: "What
  an entry says of a text" below.
  An entry with `item` has `itemTitle` too, and one with `cause` has `causeTitle`: the
  work item's title as it is now, not as it was when the entry happened. Added on
  2026-12-05, with AP-67. Since AP-102, an entry with `item` has `itemSlice` and
  `itemEpic` too, when the work item is in one: "Where an entry's work item is" below.
  The entry of a sub-agent that finished has `startedAt` too, when its start is known,
  and the entry of that sub-agent's start is left out of the feed. The 50 entries are
  counted after that. Added on 2026-12-05, with AP-68. Since AP-158, a sub-agent sent
  back has an entry for each of its ends, whose `startedAt` is the start of the stretch
  that end closes, and while it is at work again an entry of its start at its
  `startedAgainAt`: "A sub-agent at work again after its end" in [capture](capture.md).

| `what` | When | Also has |
| --- | --- | --- |
| `session-took-lead` | a session took the lead | `session` |
| `session-handed-off` | a session handed off | `session`; since AP-93, `done` |
| `session-found-dead` | a session had been silent for the limit; `at` is that moment | `session` |
| `session-came-back` | a session taken for dead showed a sign of life | `session` |
| `item-created` | a feature or a task was created | `item`, and `session` if one did it |
| `defect-filed` | a defect was filed | `item`, and `session` if one did it |
| `item-claimed` | a session claimed a work item, or got it back | `session`, `item` |
| `item-finished` | a work item was marked done | `item`, and `session` if one did it |
| `item-edited` | a work item's title, description or kind was changed; added on 2026-12-05, with AP-41 | `item`, `changed`, and `session` if one did it |
| `note-added` | a work item got a note | `item`, and `session` if one did it; since AP-93, `text` |
| `order-set` | work items were put first in the open work; added on 2026-12-06, with AP-26 | `items`, the ids as the event has them, and `session` if one did it |
| `telegram-switched` | Telegram was turned on or off for the project; added on 2026-12-06, with AP-108 | `on`, and `session` if one did it |
| `message-sent` | a session told the human something; added on 2026-12-12, with AP-294 | `session`, `messageNumber`, the message's number, `text`, and `item` when its session held one |
| `findings-sorted` | findings were sorted into kinds of fault; added on 2026-12-06, with AP-128 | `session`, `findingCount`, how many findings the sorting moved, and `kindCount`, how many kinds they went under: [the retrospective](retrospective.md), "The Quality page and the feed, first part (AP-128)" |
| `suggestion-made` | a suggestion was made; added on 2026-12-06, with AP-142 | `session`, `suggestion`, its number, and `text`: [the retrospective](retrospective.md), "The Quality page and the feed, second part (AP-142)" |
| `suggestion-state-set` | a suggestion's state was set; added on 2026-12-06, with AP-142 | `session`, `suggestion`, `state`, and `commit` or `why` |
| `cause-recorded` | a defect's cause was recorded | `item`, `cause`, and `session` if one did it |
| `finding-recorded` | a fault was recorded on a work item | `item`, and `session` if one did it; since AP-93, `text`, `foundBy` and `countsAgainst`. Since AP-56, a finding for later too, with `forLater` in place of `countsAgainst` |
| `finding-rejected` | a finding was recorded as rejected, or a fault was rejected later | `item`, and `session` if one did it; since AP-93, `text` and `foundBy` |
| `finding-withdrawn` | a finding was withdrawn | `item`, and `session` if one did it; since AP-93, `text` and `foundBy` |
| `sub-agent-started` | a sub-agent's run started; `at` is when its first reported request or tool run started | `session`, `subAgentId`, and `subAgentType` once known |
| `sub-agent-finished` | Claude Code reported that a sub-agent ended; `at` is the report's own time | `session`, `subAgentId`, `subAgentType` |
| `commit-recorded` | the portal learned of a commit that did not arrive pushed; added on 2026-12-05, with AP-64 | `commit`, the full id; `message`; `author`; `branch` when it has one; `session`, the commit's session, when it has one; `namesNoWorkItem` when it is so; since AP-93, `items` when it is not so; since AP-94, `web` when the commit has one now |
| `commits-arrived-pushed` | one state brought commits that arrived pushed; added on 2026-12-05, with AP-64 | `count`, how many they are |
| `push-recorded` | a push was recorded; added on 2026-12-05, with AP-64 | `count`, how many commits it has, and `branches`, the remotes' branches as in the event |

Of two entries of the same time, the one recorded later comes first. Until AP-93, a
note's text was not in the feed, and neither was a finding's: "What an entry says of a
text" below has them now. `changed` is a list of the names of what
an edit changed, of `title`, `description` and `kind` and in that order, whatever order
the edit named them in. [Review findings](review-findings.md) has
the rules of the three addresses, and what a finding is in an answer. A released claim
joins the feed with `release`, in S4-02.

**What an entry says of a text**

Added on 2026-12-06, with AP-93, the feed's lines name their work item. The Activity
page shows the first words of a note, a finding and a handoff, and links the work items
a commit's message names: [the pages](pages.md), "Each line of the feed says what it is
about". The feed's entries gain these keys. Each text is the exact text of its event,
with its line breaks and with nothing trimmed.

| Entry | Gains | What it is |
| --- | --- | --- |
| `note-added` | `text` | the note's whole text |
| `session-handed-off` | `done` | the whole of what the handoff says was done |
| `finding-recorded` | `text`, `foundBy`, `countsAgainst` | as the fault was recorded. Since AP-56, a finding for later has `forLater` in place of `countsAgainst` |
| `finding-rejected` | `text`, `foundBy` | of the finding that was rejected, as it was recorded |
| `finding-withdrawn` | `text`, `foundBy` | of the finding that was withdrawn, as it was recorded |
| `commit-recorded` | `items` | the ids its message names that are work items of the project now, in the order it names them |

- **`items` is on two kinds of entry,** and is a list of work items' ids on both: on
  `order-set`, since AP-26, the order of open work, the ids as the event has them, and
  on `commit-recorded` those the table above says.
- **Each of these entries always has its keys,** but `items`: a `commit-recorded` has
  either `items`, with one id at least, or `namesNoWorkItem`, and never both.
- **`finding-rejected` and `finding-withdrawn` never have `countsAgainst`,** for a
  fault that was rejected later too. A finding that was rejected does not count against
  anyone.
  Since AP-56 they never have `forLater` either, and a `finding-recorded` entry has
  one of the two.
- **A `finding-recorded` entry keeps its `countsAgainst`** when the fault is rejected or
  withdrawn later. The feed tells what happened.
- **The finding of a rejection or a withdrawal** is the one of the event's work item
  and number. Findings are numbered within their work item, so two work items can each
  have a finding 1.
- **The feed has no excerpt.** The page cuts a text down, and an API caller gets the
  whole.
- **A finding's entry has neither `foundByRun` nor `countsAgainstRun`,** though its
  event may hold them.
- **A finding that was rejected and then withdrawn** has `text` and `foundBy` in both
  entries. A withdrawn finding is left out of a work item's `findings`, and the feed
  reads its text all the same.
- **A work item's `history` stays as it is,** and so do the histories of a slice and of
  an epic. Its events held these texts already, under `details`.
- **Nothing is recorded for it.** The keys are read from events the log has already, so
  the feed of a record made before AP-93 has them too. Reading `activity` stays a sign
  of life of no session.

The three entries of commits and pushes have no `item`, `itemTitle` or `cause`, and only
`commit-recorded` has a `session`: the commit's, not who told the portal. A branch that
moved has no entry. The commits that one state brought and that arrived pushed are one
entry, at the time and the place of the first of them, and count as one of the 50. The
Activity page left the three out until AP-58, commits and pushes on the pages, wrote
their lines on 2026-12-06. Added on 2026-12-05, with AP-64.

**Where an entry's work item is**

Added on 2026-12-06, with AP-102, the Activity page shows each work item's slice and
epic, and cost. [The pages](pages.md), "Where a work item is, and what a session cost",
has what the page writes.

- **An entry of the feed with `item` gains `itemSlice`** when that work item is in a
  slice now, **and `itemEpic`** when it is in an epic now. Each is an object of two
  keys: `number` and `title`, of the slice or of the epic. A work item in no slice has
  no `itemSlice` key, and one in no epic no `itemEpic` key.
- **Both are as things are now,** not as when the entry happened, as `itemTitle` is: the
  slice and the epic the work item is in now, and the title each has now. A move changes
  the key in every entry of the work item, a taking out removes it from every one, and
  an edit of a slice's or an epic's title shows in every entry that names it.
- **Every kind of entry with `item` has them:** `item-created`, `defect-filed`,
  `item-claimed`, `item-finished`, `item-edited`, `note-added`, `cause-recorded`,
  `finding-recorded`, `finding-rejected`, `finding-withdrawn`, `item-placed`,
  `item-placed-in-epic`, `item-archived` and `item-restored`.
- **A placing keeps the keys it had.** On `item-placed`, `slice` and `from` are numbers
  and say what the placing did, and on `item-placed-in-epic` `epic` and `from` do.
  `itemSlice` and `itemEpic` say where the work item is now, which a later placing may
  have changed.
- **On `cause-recorded` they are those of `item`,** the defect. Nothing says where the
  work item of `cause` is.
- **An entry with no `item` has neither key:** a session's, a sub-agent's, a slice's
  and an epic's own entries, which keep `slice` and `epic` as numbers, `order-set` and
  `commit-recorded` with their `items`, the two other entries of commits and pushes,
  and since AP-128 `findings-sorted`, and since AP-142 the two entries of suggestions.
- **A work item's status does not matter.** A done or an archived work item keeps its
  slice and its epic in the record, and its entries have the keys.
- **A slice and an epic of the same number are two things,** and so are a slice of this
  project and the slice of that number in another project.
- **A live session of `sessions` gains `slice` and `epic`** beside `item`, in the same
  way: the `number` and the `title` of the slice and of the epic that the work item it
  holds is in now, each left out when the work item is in none. A session that holds no
  work item has neither. Its `item` stays the whole work item, with its own `slice` and
  `epic` as numbers.
- **`deadSessions` stay as they are,** and so do the live sessions of `GET
  /projects/{project}`, which have no `slice` and no `epic`.
- **A work item's `history` gains neither `itemSlice` nor `itemEpic`,** and neither do
  the histories of a slice and of an epic: their events are not feed entries. Since
  AP-60, an event
  that names a slice or an epic by its number gains its title in its `details`, and so
  does the feed's entry: [epics and slices](epics-and-slices.md), "A slice and an epic
  named in a sentence (AP-60, AP-84)".
- **The money needs no new key.** Each total of a run's `usage` has `costUsd` already.
- **Nothing is recorded for it.** The keys are read from events the log has already, so
  the feed of a record made before AP-102 has them too. Reading `activity` stays a sign
  of life of no session, and its status and its refusals are as before.

**What `activity` says of the work**

Added on 2026-12-06, with AP-40, the Activity page as a live dashboard.
[The pages](pages.md), "The section 'Work'", has what the page writes. `activity`
answers one more key, `work`, an object of three keys: `started`, `doneToday` and
`open`. All three are always there. No rule holds for the order of the keys, of `work`
or of the answer. A project with no work item answers
`{ "started": [], "doneToday": [], "open": 0 }`.

*`started`*

- **Every work item of the project whose status is started,** however long ago it was
  started. An open, a done and an archived work item are not in it.
- **Each has `id`, `kind` and `title`,** as they are now, and no `description`.
- **`slice` and `epic`,** when the work item is in one: an object of `number` and
  `title`, as a live session of `sessions` has them. One in no slice has no `slice` key,
  and one in no epic no `epic` key. `startedItems` of `GET /projects/{project}` has
  `slice` as a number, and stays so.
- **`heldBy` and `heldSince`,** when a session holds the work item now: the session's
  number, and when the claim that is held began. A work item has both or neither. One
  whose session handed off, claimed other work or was found dead has neither. One that a
  session got back has the `heldSince` of the new claim.
- **`last`,** always: the entry of the project's feed that names the work item as its
  `item` and is the newest, read from the whole record and not from the 50 entries of
  `feed`. It has every key that `feed` gives such an entry, `itemTitle`, `itemSlice` and
  `itemEpic` among them. Of two of the same time it is the one recorded later, as in
  `feed`. A started work item was claimed, and its claim is such an entry, so there is
  always one.
- **What is not its `last`:** an entry that names the work item as `cause`, an
  `order-set` or a `commit-recorded` that has it among `items`, and an entry of its
  session or of a sub-agent, which has no `item`.
- **The order:** first the work items that are held, by the number of the session that
  holds each, lowest first; then those that are not held, in the order they were
  created. A session holds one work item at a time, so no two share a number.

*`doneToday`*

- **Every work item marked done today,** newest first, as `recentlyDone` of `GET
  /projects/{project}` orders them: in the reverse of the order the log recorded them
  done, so of two done at one moment the one done later comes first. Their `doneAt` is
  not compared. It is not cut at a count. A done work item is never archived, so none
  leaves the list during the day.
- **Today is the day that holds the moment the record is read,** in the portal's time
  zone, the one the weeks of `totals` are counted in. It begins at the first moment of
  that day: a work item done at that moment is in it, and one done before is not.
- **The record reads the clock itself,** as the feed does for the sessions found dead.
  It is another reading than the one of `asOf`, a moment apart. So an answer made across
  the first moment of a day may count the day of either side, and nothing guards
  against it.
- **Each has `id`, `kind`, `title` and `doneAt`,** and `slice` and `epic` as an entry
  of `started` has them.

*`open`*

- **The count of the project's open work items,** a number: the `counts.open` of `GET
  /projects/{project}`. An archived work item is not counted.

*What stays as it is*

- **Every other key of `activity`:** `asOf`, `sessions`, `deadSessions`, `telegram` and
  `feed`, which still has 50 entries at most.
- **`GET /projects/{project}`,** the briefing, a work item's own answer and its
  `history`.
- **The status and the refusals:** a project that does not exist is refused with 404,
  as before, and the answer of a project that exists is 200.
- **Nothing is recorded for it.** The keys are read from events the log has already, so
  a record made before AP-40 has them too. Reading `activity` stays a sign of life of
  no session, and adds no event of any kind.
- **What it may cost:** the page asks for the answer every 5 seconds, and every read of
  the record goes through the whole log of the project. So `work` reads the work items,
  the claims, the slices, the epics and the feed once each for an answer, not once for
  each work item, and the feed's entries are worked out once for `feed` and for every
  `last`. On the real record of 2026-12-06, of 17,593 events, the answer without `work`
  took about 3.1 seconds, and `work` adds about 0.7 seconds to it. The work items done
  today are a read of their own. AP-33, the portal stays fast as its record grows, has
  the whole. Since AP-33 the log is read from its file once and kept, and the
  whole answer takes about 0.2 seconds on a record of 19,132 events. Each read of the
  record still goes through every event of the project, in memory:
  [the records](records.md), "How the log is read". Since AP-120 the claims, the runs
  and the work items worked out of the events are kept, and brought up to date with the
  new ones: [the records](records.md), "What the answers keep".
- **In the record, two reads are new:** the last entry of each of some work items of a
  project, and the work items of a project done today. Each refuses a project that does
  not exist, as the feed does, and the first leaves out an id that is no work item of
  the project.
- **Who reads `work`:** the Activity page, and nothing else. The messages on Telegram,
  which are not built yet, read `feed`.

**The repository and its commits**

Added on 2026-12-05, with AP-63. [Commits and pushes](commits-and-pushes.md) has the
rules in full.

*What `POST .../repository` takes*

- **`remotes`,** since AP-94, a commit's id leads to the commit on GitHub: left out, or
  a list, which may be empty. Each has `name`, text of at least one character, and
  `web`, an address of the form `https://github.com/OWNER/REPO`. One name twice does
  not fit. [Commits and pushes](commits-and-pushes.md), "A commit's link to GitHub"
  and "The addresses", has the rules in full.
- **`commits`:** a list, which may be empty. Each has `id`, 40 characters, each a digit
  or a letter from `a` to `f`; `parents`, a list of such ids, which may be empty;
  `message`, any text; `author`, text of at least one character; and `at`, a time as
  ISO 8601 text with `Z` or an offset. The time is kept in whole seconds, in UTC.
- **`branches`:** a list, which may be empty. Each has `name`, text of at least one
  character; `remote`, the same, or left out for a branch of the clone; and `tip`, an id.
- **Since AP-94, `remotes` that do not fit are refused with 400 too,** before 404 and
  409 as the rest of the body: no list, an entry that lacks `name` or `web` or has one
  of another type, a `web` not written so, or one `name` twice.
- **A body that does not fit is refused with 400:** a needed field is missing or of
  another type, an id is not written so, one id is twice in `commits`, or two entries of
  `branches` have the same `name` and the same `remote`. An unknown project comes after,
  with 404, and a commit that is missing after that.
- **A commit that is missing** is refused with 409 and the line "The portal lacks commit
  {id}: send every commit that a branch has." It is the first one missing: the commits
  in their order, each one's parents in theirs, then the branches' tips. Nothing is
  recorded from a refused state.
- **Whatever else the body holds is not read,** a `session` included. A state is no sign
  of life of any session, and its events are an API caller's.

*What the three addresses answer*

- **`branches`:** each branch the portal has, with `name`, `remote` when it has one, and
  `tip`. The clone's branches come first, by name, then the remotes' by remote and then
  by name.
- **`notPushed`:** the ids of the commits that are not pushed, oldest first.
- **`remotes`,** since AP-94, a commit's id leads to the commit on GitHub: each remote
  the portal has, with `name` and `web`, in the order of their names. A list, which
  may be empty. `GET .../repository` and the answer of `POST` have it.
- **A commit's `web`,** since AP-94: the address of its page on GitHub, when it is
  pushed to a remote the portal has. Left out otherwise. `GET .../commits`, a work
  item's `commits` and the feed's `commit-recorded` entry have it.
- **`commits`:** each with `id`, `message` (its first line), `author`, `at`, `branch` when
  it has one, as `name` and `remote`, and `state`: `pushed`, `not-pushed` or
  `on-no-branch`.
- **A commit's `workItems`:** each id its message names that is a work item of the
  project, in the order named, as `id`, `kind` and `title` as they are now. A list,
  which may be empty. `namesNoWorkItem` is `true` when it is empty, and left out
  otherwise. The ids themselves are not answered. Added on 2026-12-05, with AP-64.
- **A commit's `session`:** the number of the session whose claim on one of its work
  items covered the commit's time, the work items tried in their order and each one's
  claims oldest first. A claim covers the commit from the second it began up to, and
  not at, the second it ended. It is left out when no claim covers the commit, and can
  change when a session is found dead. Added on 2026-12-05, with AP-64.
- **A work item's `commits`,** on `GET .../items/{item}` alone: the commits that name
  it, oldest first, each as `GET .../commits` answers it. The other addresses that
  answer a work item, and the text of `look_up`, do not have them. Added on 2026-12-05,
  with AP-64.
- **A project with no commit** answers with empty lists.

**Where the portal listens**

- **Starting it:** `bash tools/start-portal.sh`. It stays in its terminal until Ctrl+C.
- **The port** is 4270. The environment variable `PORT` changes it, from 1 to 65535.
- **The data** is the file `DATABASE_FILE` names. The portal has no file of its own
  choosing: with none named it refuses to start. `tools/start-portal.sh` names the real
  record, `~/.local/share/agents-portal/portal.sqlite`.
- **The request's host** must be `127.0.0.1` or `localhost`, with the portal's port.
- **The silence limit** is 30 minutes. `SILENCE_LIMIT_MINUTES` changes it, from 1 to
  1440, for a check that cannot wait.
- **The real record keeps the 30 minutes.** Dead sessions are worked out from the log on
  every read, so another limit would read its past differently. The portal refuses to
  start with `SILENCE_LIMIT_MINUTES` unless `DATABASE_FILE` names another file.
- **A setting that does not fit** stops the start with one line that names the variable.
- **To try the portal out,** start a second one with its own `PORT` and `DATABASE_FILE`.
  The line it prints at start names its data file, and its silence limit when that is
  not 30 minutes.
- **The line the portal prints at its start names no page and no address but two,**
  since AP-246: where it listens, and where every page and every address is listed. It
  reads "The portal listens on http://127.0.0.1:4270, every page and address is listed
  at http://127.0.0.1:4270/api, data file " and the file, and then, when the silence
  limit is not 30 minutes, ", silence limit 5 minutes". Until then it named `/api`,
  `/mcp/{project}`, `/v1/logs`, `/setup` and six of the pages, and fell behind each time
  a page was added: [the review of the addresses](addresses-review.md) has what was
  found. The page at `/api` is made from the code's own table of routes, so the line
  cannot fall behind again. It starts with "The portal listens", which
  `tools/time-answers.ts` waits for.

The settings were added on 2026-12-05, with S1-13, D-02 and D-03.

**What the portal logs**

Added on 2026-12-05, with AP-34. The portal prints one line for each thing below, to its
standard output. Each line starts with the clock time of the machine, as `HH:MM:SS`.

| What | The line says | Example |
| --- | --- | --- |
| A write through REST, but since AP-263 not a `POST /context` that recorded nothing | the method and address, the status, the session if the call names one, and how long it took | `14:02:11 POST /api/projects/AP/items/AP-6/claim 200 session 4, 3 ms` |
| A call of an MCP tool | the project, the tool, the session, how it ended, and how long it took | `14:02:11 tool AP claim, session 4: done, 5 ms` |
| A batch of reports | the project and session it was recorded for, and how many reports were recorded and dropped | `14:02:15 reports AP session 4: 6 recorded, 1 dropped` |
| Reports with no session | the whole Claude Code session id, once for each id | `14:02:15 reports dropped: Claude Code session 55335988-fb03-4b43-b600-93f93a9db0da has no session here that is not ended` |
| A refusal | the method and address, the status and the refusal's one line | `14:02:20 GET /api/projects/XX 404 The project XX does not exist.` |
| A fault of the portal | the method and address, 500, and the error with where it came from | |
| A message Telegram refused, since AP-108 | the project, the code and Telegram's words | `14:02:20 Telegram refused the message for AP: 403 Forbidden: bot was blocked by the user` |
| Telegram not reached, since AP-108 | the project and, since AP-111, why and after how long; for the messages of AP-107 once, until it is reached again | `14:02:20 Telegram was not reached for AP: the connection failed (ECONNREFUSED), after 12 ms`; a pass refused for too many messages reads `Telegram was not reached for AP: refused with 429` |
| A question Telegram refused, or the change of its message, since AP-117 | the question's number, the project, the code and Telegram's words | `14:02:20 Telegram refused question 4 for AP: 400 Bad Request: ...` and `14:02:20 Telegram refused the change of question 4 for AP: 400 Bad Request: message is not modified` |
| What was sent of the questions could not be kept, since AP-117 | the file's path, once until a write works | `14:02:20 What was sent to Telegram of the questions could not be kept: /home/anna/.local/share/agents-portal/portal.telegram-questions.json` |
| Telegram reached again, since AP-107 | the project | `14:03:05 Telegram is reached again for AP` |
| A fault while sending to Telegram, since AP-107 | the project and the fault's message | `14:02:20 The pass for Telegram failed for AP: ...` |
| What was sent could not be kept, since AP-107 | the file's path, once until a write works | `14:02:20 What was sent to Telegram could not be kept: /home/anna/.local/share/agents-portal/portal.telegram-sent.json` |
| Reading from Telegram failed, since AP-118 | how the reader's call failed: not reached and why, or refused with the code and Telegram's words; once for a run of failures, and not when a `disconnect` ended the call | `14:02:20 Reading from Telegram failed: not reached, the connection failed (ECONNREFUSED)` and `14:02:20 Reading from Telegram failed: refused, 409 Conflict: terminated by other getUpdates request; make sure that only one bot instance is running` |
| Reading from Telegram works again, since AP-118 | nothing more, at the first call answered after a run of failures | `14:03:05 Reading from Telegram works again.` |
| A reply to a tap or a message that Telegram did not take, since AP-118 | the update's number and how the call failed; it is not made again | `14:02:20 Telegram did not take the reply to update 5: refused, 400 Bad Request: query is too old` |
| What was read could not be kept, since AP-118 | the file's path, once until a write works | `14:02:20 What was read from Telegram could not be kept: /home/anna/.local/share/agents-portal/portal.telegram-read.json` |
| A round of reading from Telegram that throws, since AP-118 | the fault's message, at each such round; the next round comes 5 seconds later | `14:02:20 A round of reading from Telegram failed: ...` |

- **A read that is answered is not logged,** a page included. The Activity page asks
  every 5 seconds.
- **A tool call is one line,** not one for each REST call the tool makes inside the
  portal. A refused tool call says "refused", how long it took, and then the refusal's
  line: `tool AP claim, session 4: refused, 5 ms: ...`. A fault inside a tool call says
  "failed" and the error with where it came from. A call whose input does not fit is
  refused before the tool runs, and is not logged.
- **A write that is refused is logged as a refusal,** not as a write.
- **A refusal with no line of its own** is logged with its method, address and status
  only: a page for an unknown project, since AP-244 the page for an address that is not
  there, and what the MCP transport refuses.
- **`lead` names no session when it is called,** so its line says the session it opened.
- **A session's reports line counts as dropped** the reports made before its lead.
- **A batch that holds none of the three reports is not logged.** Claude Code sends many
  that hold only other kinds.
- **Reports with no session are logged once for each Claude Code session id** since the
  portal started. Telemetry is on for the whole machine, so sessions of other projects
  send theirs too.
- **Nothing a line holds comes from a report's other attributes,** so no email or account
  is logged.

**The order of open work**

Settled on 2026-12-06, with AP-26. `POST /projects/{project}/order` puts the work items
it names first in the project's open work. The `manage` tool came with S4-02:
until then an agent set the order through REST, as it made an edit. Since AP-25, built on 2026-12-07, the tool does it: "The `manage` tool, a claim released and a cause recorded later (AP-25)" below.

What it sets is the order of the work items: one list of the project's open work items,
in which a slice has no part. It is called "this order" below.
[Epics and slices](epics-and-slices.md), "The order of open work", says how a reader
that shows slices lays the list out: the slices in their order, and inside each slice
its open work items in this order.

*What the address takes*

- **`items` is needed:** a list of ids of work items, in the order wanted. Each is a text
  of at least one character. The empty list is taken.
- **`session` is taken or left,** as for a note: with it the session is recorded as who
  did it and the call is its sign of life, without it an API caller is.
- **A body that does not fit is refused with 400, before the sign of life:** `items` is
  missing, is not a list, or has an entry that is not a text of at least one character,
  or `session` is not a whole number from 1. A field the address does not know is
  ignored.

*What it does*

- **The work items named go first, in the order given.** The open work items not named
  follow them, in the order they had among themselves.
- **It names open work items of the project only, each once.** An order that names
  anything else is refused with 400, after the sign of life. No `order-set` is added and
  the order stays as it was.
- **The refusal's line names every id that does not fit,** of all three sorts at once:
  "The order must name open work items of the project, each once. Named twice: AP-3. Not
  open: AP-5, AP-7. Not a work item: AP-99." A sort with no id is left out of the line.
  The ids of a sort are in the order the body first names them, each once, with ", "
  between them.
- **An id is in the line as it was sent,** whatever its length and with any line break
  it has, as it is in the refusal of a work item that does not exist.
- **Each id is under one sort.** "Not a work item" is an id that is not exactly the id
  of a work item of this project: the id of another project's work item is that, and so
  is "ap-3" for AP-3. "Not open" is a work item of the project that is started or done,
  and since AP-27 one that is archived.
  An id of these two sorts is named once under its sort, however often the body names
  it, and is not under "Named twice". "Named twice" has the open work items of the
  project that the body names more than once.
- **An order that names an open work item twice is refused,** also when it would change
  nothing without the second naming: the first open work item named twice is refused.
- **It adds `order-set`:** the ids, in the order given, as `items`.
- **An order that leaves the open work as it is adds no `order-set`,** and is answered
  as any other. That is so when the work items named are already the first of the open
  work, in the order given, and always for the empty list. With a session named it is
  still that session's sign of life.
- **Until an order is set, the open work is in the order the work items were created.**
  A work item created after an order was set goes last.
- **A work item that is claimed leaves the open work,** and the others keep the order
  they have. No work item becomes open again, but for one: since AP-27 an archived work
  item that was never claimed is open again when it is brought back, and goes last.
- **The order is the project's own.** An order set in one project changes nothing in
  another.
- **A slice has no part in it.** A work item that is placed in a slice, moved to another
  or taken out keeps its place in this order.
- **A work item's own answer gains nothing.** Its place is read from the lists, and
  `GET /projects/{project}/items/{item}` has no key for it.

*Who may do it, and which refusal comes first*

- **Any session of the project, whatever it holds, and any API caller.**
- **Of the refusals that apply, the first of these is the answer:** the body does not
  fit, 400; the project does not exist, 404; the session is not one of the project,
  404; the session has ended, 409; the order names what it must not, 400. The first
  four have the lines every write has for them, and none of the four records anything.

*What it answers*

- **200 and `openItems`:** every open work item of the project in its order, each as
  `GET /projects/{project}` has it: `id`, `kind`, `title`, and `slice` when it is in
  one.

*Where the order is read*

- **The briefing's open items** are the first ten of the open work in this order, with
  the count of the rest, whatever slices the work items are in. That holds until the
  briefing's lines for slices are built: [epics and slices](epics-and-slices.md), "The
  briefing", has them. From then on the briefing lists the open work under its slice,
  and inside each slice in this order.
- **`openItems` of `GET /projects/{project}`** is the one list, in this order. So is the Open section
  of the Project page, inside each of its groups: the groups stay in the slices' order,
  with "In no slice" last. A work item put first is the first of its group, and not of
  the section.
- **Every other list of work items stays as it is:** `startedItems`, `recentlyDone`,
  `GET /projects/{project}/items`, and the work items of a slice and of an epic.
- **The feed gains one kind of entry, `order-set`,** with `items`, the ids as the event
  has them, and `session` if one did it. It has no `item` and no `itemTitle`. On the
  Activity page it is a line alone, and it ends a group of lines as any line with no
  `item` does.
- **An entry's `items` is never empty:** the empty list adds no event, so the page has
  no sentence for none.
- **Its sentence on the Activity page counts the work items named** and names none of
  them: "put 1 work item first in the open work", "put 3 work items first in the open
  work". It has no link. Its mark is "change", grey, as "put the slices in order" has.
  A test pins the two sentences and the mark's word.
- **It is in no work item's history.** It names a list of work items, and a work item's
  page shows where the work item stands in no order.

*Left out*

- **A place other than first.** To move a work item down, the ones wanted before it are
  named.
- **The order through an MCP tool,** which came with `manage`, in S4-02, built with
  AP-25.

**Archiving a work item**

Settled on 2026-12-06, with AP-27, on three choices of the human: only work that is not
done is archived, what was archived can be brought back, and archiving an epic or a
slice is a work item of its own. Archiving a project is a work item of its own too. The
`manage` tool came with S4-02: until then a work item was archived through REST. Since AP-25, built on 2026-12-07, the tool does it: "The `manage` tool, a claim released and a cause recorded later (AP-25)" below.

*The one rule*

- **An archived work item is left out of every list and every count of work items.** A
  place that names one work item by its id still names it, with the status "archived".
  The one count that has it is the count of the archived, `archived` of a project's
  `counts`.
- **The lists and counts it leaves:** `open`, `started` and `done` of `counts`, and
  `startedItems` and `openItems`, of `GET /projects/{project}`; the briefing's started and open items; the open work and
  its order; `GET /projects/{project}/items` and a search, unless they ask for it as
  below; the work items, the `counts` and the state of its slice and of its epic; and
  in the totals `defectsFound`, the one figure there that counts work items. Since
  AP-37, the rows of `defects` in the totals too, which are the defects that figure
  counts.
- **No archived defect has a cause today.** A cause is recorded when a defect is marked
  done, and done work is not archived. So the `defectsCaused` of a work item's answer
  and of a row of the totals hold no archived defect. When a cause can be recorded
  earlier, with S4-02, an archived defect is left out of both.
- **The places that still name it:** its own answer and its Item page, `look_up` with its
  id, a defect's cause, the claims a session held, the work item a dead session held,
  in the briefing and on the pages, the feed's lines, and a commit that names it.
- **What was spent on it stays counted** wherever usage and time are counted: a
  session's usage and time, and in the totals the headline `usage` and the whole of
  `time`, `defectWorkingMs` included, and `defectsWorkedOn`, which counts by time
  worked. Its usage is not "unassigned".
- **Figures that are not built yet are settled when they are built:** the sums of a
  slice and of an epic, the Projects page, and the Quality page. The Projects page was
  built on 2026-12-08, with AP-18, and shows no usage and no time. The findings of an
  archived work item stay findings, and are counted as such. Since AP-37, two of the
  Quality page's lists are settled: "The `totals` address: agents and defects (AP-37)"
  above. Since AP-44, its figures of findings and of rework are settled too, and they
  count the findings and the rework of an archived work item:
  [review findings](review-findings.md), "The figures on `totals`, exactly (AP-44)".
  Since AP-38, the figures of each week are settled as the headline's are: an archived
  defect is in no week's `defectsFound`, and what was spent on an archived work item
  stays in the weeks.

*Archiving: `POST /projects/{project}/items/{item}/archive`*

- **It takes `session`,** taken or left, as for a note: with it the session is recorded
  as who did it and the call is its sign of life, without it an API caller is. A body
  that does not fit is refused with 400 before the sign of life.
- **Any session of the project may archive, whatever it holds, and any API caller.** So
  for bringing back.
- **An open work item is archived, and a started one that no session holds.** A work
  item whose claim lapsed with a dead session is not held.
- **A dead session that asks to archive the work item it held is refused.** Its call is
  its sign of life, which comes first and gives it the claim back, so the work item is
  held by it.
- **A work item that a session holds is refused with 409,** the session that asks
  included: "Work item AP-5 is held by session 7: it can be archived when no session
  holds it."
- **A done work item is refused with 409:** "Work item AP-5 is done: done work is not
  archived."
- **It adds `item-archived`,** with the item. The work item's status is then "archived".
- **A work item that is archived already adds no `item-archived`,** and is answered as
  any other. With a session named it is still that session's sign of life.
- **It is answered** with 200 and `item` alone, as an edit is: the work item as its own
  answer has it under `item`, with the status "archived".

*Bringing back: `POST /projects/{project}/items/{item}/restore`*

- **It takes `session`,** as the archive does.
- **It adds `item-restored`,** with the item. The work item is then open when it was
  never claimed, started when it was, and held by no session. Its title, its notes, its
  slice and its epic are as they are in the record, with what was changed while it was
  archived.
- **No session gets it back.** An archive ends every claim on the work item for good: a
  dead session that held it and comes back does not get it back, whether it is still
  archived or was brought back before the session returned.
- **It is in every list again.** In a list in the order created it is at its own place.
  In the order of open work it goes last, as a work item created at that moment does,
  whatever place it had before.
- **A work item that is not archived adds no `item-restored`,** a done one too, and is
  answered as any other. With a session named it is still that session's sign of life.
- **It is answered** with 200 and `item` alone, as the archive is.

*Both addresses: which refusal comes first*

- **The first of these that applies is the answer:** the body does not fit, 400; the
  project does not exist, 404; the session is not one of the project, 404; the session
  has ended, 409; the work item does not exist, 404; and for archiving alone, the work
  item is done or held, 409. The first four record nothing, and the last two only the
  sign of life.

*What an archived work item takes, and what it refuses*

- **A claim is refused with 409:** "Work item AP-5 is archived: restore it first." So is
  a handoff that marks it done, whole, as a handoff with any refusal is, and so is a
  finding recorded on it.
- **In a handoff the archived refusal comes first for its work item:** the work items
  marked done are judged in the order named, and for each one "archived" is judged
  before held, never claimed and the cause.
- **A dead session that comes back does not get an archived work item back,** as when
  another session took it.
- **A handoff may mark it done once it is brought back,** by a session that claimed it
  before, the session whose claim the archive ended included, when no session holds
  it: the handoff's own rule, "held, or never claimed", is as it was. What the archive
  ends for good is the holding, not the having claimed.
- **A cause may name it.** A finish or a handoff that names an archived work item as a
  defect's cause is taken, as with any work item.
- **An order of open work that names it** is refused, with its id under "Not open":
  "Not open" is since AP-27 a work item of the project that is started, done or
  archived.
- **Everything else is taken as on any work item:** an edit of its title, description
  or kind, a note, a note left by a handoff, a placing in a slice or in an epic, and a
  finding of its own rejected or withdrawn.
- **Its number is never used again.** A work item created after it gets the next number
  that no work item of the project ever had.

*Asking for the archived*

- **`status` takes a fourth value, `archived`,** on `GET /projects/{project}/items`, on
  `GET /projects/{project}/search` and in `look_up` with a text. With it the answer has
  the archived work items alone, in the order created. With no `status`, and with any
  other, it has none of them. `text` and `kind` narrow the archived as they narrow the
  others: `GET /projects/{project}/items?status=archived&text=zebra` has the archived
  work items that the text finds.
- **A `status` that is not one of the four is refused with 400,** with the line every
  input that does not fit has.
- **A search with `status` `archived` finds no handoff,** as with any `status`.

*In the answers*

- **A work item's `status` is one of four:** `open`, `started`, `done`, `archived`.
- **`counts` of `GET /projects/{project}` gains `archived`,** the number of archived work
  items, 0 when there is none. Its `open`, `started` and `done` leave them out. The
  `counts` of a slice and of an epic stay three numbers.
- **A slice and an epic work out their state from the work items left.** One whose every
  work item left is done reads "to be checked" or "all done", and one with none left
  reads "open", as one with no work items.
- **The feed gains two kinds of entry,** `item-archived` and `item-restored`, each with
  `item`, `itemTitle` and `session` if one did it, as `note-added` has them.
- **A work item's history has both,** as it has every event that names it.

*On the pages and in the tools*

- **The Project page's head counts the archived** as a fourth figure after the three,
  built as they are: a large number over the word "archived", in grey, the colour of
  its mark. With none archived the head has its three figures and names no archived.
- **The status "archived" is a mark,** grey, on the work item's own Item page, under its
  title. No row of a list has it, since the lists leave the work item out.
- **The feed's sentences** are "archived AP-5" and "brought AP-5 back", each with the
  work item named as every line of the feed names its work item. In the work item's own
  history they read "archived" and "brought back". Their mark is "change", grey.
- **`look_up` with the id** answers the detail, its first line with the status alone:
  "AP-5 feature, archived: " and the title. It names no holder. The refusal's "restore
  it first" was done through REST until `manage` was built, with AP-25.
- **The tools' refusals** are REST's lines: `claim` on an archived work item, and
  `handoff` that marks one done.

*Left out*

- **Archiving a project,** and an epic or a slice: each is a work item of its own.
  Since AP-99, [epics and slices](epics-and-slices.md) has the rules for an epic and a
  slice.
- **A list of the archived on a page.** The Project page counts them, and they are
  reached by their id, or through `status` `archived`.
- **A tool for agents to archive and to bring back with,** which came with `manage`,
  in S4-02, built with AP-25.

**The `manage` tool, a claim released and a cause recorded later (AP-25)**

Settled on 2026-12-07, with AP-25, S4-02 of the build plan. Agents get the eleventh tool
of "The MCP tools" above, `manage`, the one that was not built, for the rare changes that put the record right. Until then an agent made them
through REST, and two of them nobody could make: end a claim by hand, and record a cause
on a defect that is done. This block adds those two addresses, `release` and `cause`,
and the tool.

*The `release` address*

- **`POST /projects/{project}/items/{item}/release` ends the claim on the work item,**
  whichever session holds it. Its body takes `session` or leaves it, as for a note: with
  it the session is recorded as who released and the call is its sign of life, without
  it an API caller is. It answers `item`, as `archive` does.
- **Any session that has not ended may release, its own claim or another session's.**
  The claim it corrects is most often another session's: one that still shows signs of
  life and works on something else. A session found dead needs no release, since its
  claim ended already. An ended session is refused as in every call, and an unknown one
  is answered with 404.
- **It adds one `item-released` event,** with the work item, by the session or the API
  caller. Where it is read: `src/record/claim-reading.ts`, which is the one place that
  works the claims out, ends the claim on the work item at the event's time. Every
  reader of claims reads through it: who holds what, the claims of a work item and of a
  session, the time and the cost of a work item, the timeline, the briefing.
- **The work item stays started,** and is held by no session, as after a handoff that
  left it unfinished. It can be claimed again by any session, archived, and edited.
- **A work item that no session holds is refused with 409:** "Work item AP-2 is held by
  no session: there is no claim to release." So it is for one that is open, started and
  not held, done or archived, and for one whose session was found dead. Nothing is
  recorded.
- **The session that held it is not told.** Its next `finish` or `finding` is refused as
  for any work item it does not hold, with the line that tells it to claim first. What
  it spends until it claims again reaches no work item, as between two claims. Its
  handoff can still mark the work item done while no other session holds it, as a
  handoff does for any work item its session claimed at some time. A question it asked
  stays open.
- **The refusals are in the order of `archive`:** the body, the project, the session,
  the work item, then that no session holds it.
- **A released claim is not a lapsed one.** A session whose claim was released and that
  is then found dead has no work item in the briefing's dead sessions, and gets none
  back when it returns.
- **The feed and the history** have a release as they have an archive: the feed's
  sentence is "released AP-5", with the work item named as every line names it, in the
  work item's own history "released", and its mark is "change", grey. The entry's `what`
  is `item-released`. Telegram gets no message for it, as for an archive.
- **An address beside it:** `release` is a fixed word after the work item, like `claim`
  and `archive`, so no pattern of another address takes it.

*The `cause` address*

- **`POST /projects/{project}/items/{item}/cause` records the cause of a done defect,
  or corrects the one it has.** Its body takes `cause`, the id of a work item, and
  `session` or leaves it, as above. It answers `item`.
- **Only a done defect takes it.** A defect that is not done states its cause at its
  finish, as before. So "no archived defect has a cause" of "Archiving a work item"
  still holds, since done work is not archived.
- **The cause is another work item of the same project, of any status,** an archived one
  included, as at a finish.
- **The word `unknown` is refused,** for a defect with no cause too, where it would
  change nothing.
- **It adds one `cause-recorded` event,** the kind a finish adds, with the defect and the
  cause. The defect then has the newer cause wherever it is shown or counted: its own
  answer, the defects its cause item caused, `defectsCaused` of the totals' rows and its
  rows of `defects`, and the Quality page. Where it is read: `recordCause` in `src/record/work-item-reading.ts`
  keeps the newest, and those readers ask the work item for its cause.
- **The cause it has already records nothing,** and is answered as done, with the work
  item as it is.
- **The old cause item keeps the first event in its history,** and the new one gets the
  correction: a history tells what happened and is not rewritten.
- **The lines of a finish stay word for word.** The two refusals below that a finish
  has too, for a work item that is not a defect and for a cause that does not fit, end
  differently here, since a finish's lines speak of finishing again and of `unknown`.
- **The refusals,** checked in this order, each with nothing recorded:
  - the work item does not exist: 404, the line of every address;
  - it is not a defect: 400, "Work item AP-1 is not a defect, so it has no cause:
    record a cause on a defect.";
  - it is archived: 409, "Work item AP-5 is archived: restore it first.";
  - it is open or started: 409, "Work item AP-5 is not done: its cause is stated when it
    is finished.";
  - the cause is the word `unknown`: 400, "\"unknown\" is no work item: name the work
    item that caused AP-3.";
  - the cause is the defect itself, or its key is not the project's: 400, "Work item
    XY-1 cannot be the cause of AP-3: name another work item of the same project.";
  - the cause names no work item: 404, the line of every address.
- **A cause that is no id is refused by one of the last two, as at a finish.** The key of
  an id is what stands before its last hyphen, and for a text with no hyphen all but
  its last character (`projectKeyOf` in `src/record/project-key-of.ts`). So "zebra" is
  of another project, 400, and "AP1", or "AP-1 " with a space at its end, is a work
  item of the project that does not exist, 404.
- **A body without `cause`, or with one that is not a text of at least one character,**
  is refused with 400 before the sign of life, as every malformed body.
- **The work of a period lists a defect once,** at the place of its newest
  `cause-recorded` of the period and with the cause that event names. Until now each
  such event was a row, which was the same thing while a defect had one. Where it is
  read: `defectsIn` in `src/record/work-since-last.ts`, which the work since the last
  retrospective and a past retrospective's "What it read" both go through. So a past
  retrospective keeps the cause it read, when the cause is corrected after its period,
  and a defect edited to another kind stays in the list with the event's cause, as
  [the retrospective](retrospective.md) has it.
- **A correction is a sign that a retrospective is due,** as a cause recorded at a
  finish is: the count of defects that got a cause counts the work items with a
  `cause-recorded` after the mark (`src/record/retrospective-due.ts`), each once.
- **The feed and the history** word a cause recorded later as they word one recorded at
  a finish. Nothing changes there.

*The tool*

- **`manage` takes `session`, `action`, and the fields of the action.** A field the
  action lacks is left out of the body, for the address to refuse, and a field of
  another action is not sent.

| Action | Fields | REST call | Answer |
| --- | --- | --- | --- |
| `create` | `kind`, `title`, `description` | `POST .../items` | "Created AP-190." |
| `edit` | `item`, and any of `title`, `description` and `kind` | `POST .../items/{item}/edit` | "Edited AP-5." |
| `note` | `item`, `text` | `POST .../items/{item}/note` | "Added a note to AP-5." |
| `order` | `items`, a list of ids | `POST .../order` | "Put 3 work items first in the open work.", "1 work item" for one, and "0 work items" for the empty list |
| `archive` | `item` | `POST .../items/{item}/archive` | "Archived AP-5." |
| `restore` | `item` | `POST .../items/{item}/restore` | "Brought AP-5 back." |
| `cause` | `item`, `cause` | `POST .../items/{item}/cause` | "Recorded AP-3 as the cause of AP-5." |
| `release` | `item` | `POST .../items/{item}/release` | "Released AP-5." |

- **Every call names the session,** so each is the session's sign of life, and each
  change is recorded as the session's.
- **An unknown action is refused before any call of the API,** with the list: "No action
  "x": the actions are create, edit, note, order, archive, restore, cause and release."
  So it is no sign of life, as with `retrospective`.
- **An action that names its work item in the address and is called without `item`** is
  refused before any call of the API too: "The action edit needs "item": the id of the
  work item."
- **An action that changes nothing answers its line all the same:** `archive` of an
  archived work item, `restore` of one that is not archived, and `cause` with the cause
  the defect has. The work item is as the line says.
- **A refusal of the address is the tool's refusal,** REST's one line, as for every
  tool. A session that came back is told so in the first line, as in every tool.
- **The fields that take a text say its shape in a line,** as [the texts](texts.md),
  "Where the guidance is carried", asks: `title` and `description` as `claim` says them,
  and `text` as a note: one sentence, or a first line and then the labelled parts.
- **The `/lead` skill names the tool and its eight actions** in one entry of "While
  working", in `templates/skills/` and in this repository's copy, and its list of the
  portal's tools gains `manage`.
- **What it may cost:** one call of the API for each call of the tool, and each address
  reads what it read before. `release` reads the claims once.

*Left out*

- **Taking a cause away,** so that a defect's cause is unknown again. The word `unknown`
  is refused.
- **Naming a slice or an epic at `create`,** and the actions for slices and epics:
  create and edit either, place a work item, order the slices, close and reopen a slice.
  [Epics and slices](epics-and-slices.md), "The tools", has them, and they come with the
  portal's slice "You see an agent check a slice, close it and say what it saw".
- **Telling the session whose claim was released,** and a line on the pages that says a
  claim ended by a release and not by a handoff.
- **Archiving a project,** which is AP-98, a project can be archived and brought back.
  Archiving an epic or a slice has its rules since AP-99:
  [epics and slices](epics-and-slices.md), "Archiving an epic or a slice (AP-99)".

**What comes with later slices**

| Address | Comes with |
| --- | --- |
| `totals` | Slice 2: AP-8, then AP-37, AP-44 and AP-38 |
| `release` and `cause`, and the `manage` tool | S4-02, built on 2026-12-07, with AP-25. `edit` was built ahead, with AP-41 |
| `archive` of a project | AP-98, a project can be archived and brought back. `archive` of a work item was built on 2026-12-06, with AP-27 |
| The claims a session held before, on one session | S3-05 |
| `activity` | AP-32, the Activity page |

### Two more addresses

- **Telemetry intake:** the address Claude Code's reports are sent to. It is
  `POST /v1/logs`, at the portal's root. [Capture](capture.md) says what it takes and
  answers.
- **Setup guide:** `GET /setup` returns a short plain-text guide for an agent.
  [The setup guide](setup-guide.md), "The address", has its rules.

## Setting up a repository

Agreed on 2026-12-08, with AP-28: [the setup guide](setup-guide.md)
says where the agent reads the guide, what it does step by step, and what it does with
what a repository already has.

1. The agent reads the setup guide.
2. It creates the project with `POST /projects`, when the portal does not have it.
   Since AP-197 it first writes the MCP registration of step 3, and only then creates
   the project, so that a registration Claude Code refuses leaves no project behind:
   [the setup guide](setup-guide.md), "What the guide tells the agent", has the order.
3. It writes the MCP registration and the two skills into the repository, three since
   AP-127. Since AP-116,
   also the waiting script beside the `/lead` skill, `wait-for-answer.py`, and
   `.claude/settings.json` with the one entry that lets the script run with no prompt,
   from `templates/settings.json`. Since AP-180, also `tab-title.py` beside the `/lead`
   skill, and the settings with their two new lines. A repository set up before is set up again for
   them: [questions on Telegram](telegram-questions.md), "The answer wakes the session
   that asked (AP-116)".
4. It installs the repository script: in the clone, it runs
   `python3 "{folder}/templates/repository-script.py" install`, where `{folder}` is the
   folder of the portal that runs, which the guide names. The script copies itself and its git hook into the clone's git
   folder, and sends the portal every commit that a branch has. It reads the portal's
   address and the project from the MCP registration of step 3.
5. It installs the worktree script, since AP-228: in the clone, it runs
   `python3 "{folder}/templates/worktree-script.py" install`. The script names the
   clone's main branch, copies itself into the clone's git folder, and makes the clone
   known to the portal with `POST /projects/{project}/clone`, from the same
   registration. When it cannot name the main branch, the agent asks the human for one
   and runs it again with `--main-branch`. In a repository with no commit yet there is
   no branch to name: the agent does not ask, and says that `install` is run again once
   the repository has a commit. [The setup guide](setup-guide.md), "What
   the guide tells the agent", step 8, and [worktrees](worktrees.md), "The script".
6. The next session in the repository starts with `/lead`.

Step 4 was added on 2026-12-05, with AP-65. `install` refuses, with one line and
changing nothing, a clone that is shallow, that keeps its hooks elsewhere with
`core.hooksPath`, or that has a `reference-transaction` hook of its own, and a git older
than 2.28. It ends with one line: the count of commits the portal has, or that the portal
did not answer, or what the portal refused. [Commits and pushes](commits-and-pushes.md)
has the rules in full.

Two steps stay with the human, and neither is the portal's to remove:

- Claude Code asks the human to approve a repository's MCP server the first time.
- Telemetry is switched on once per machine, in the human's own settings.

Since AP-180 a third step belongs to the terminal, once per machine, for a tab to show a
session's title: in Windows Terminal, "Suppress title changes" is turned off for the
profile. [Session names](session-names.md), "What the terminal must allow".

## To test when building

Nothing. The two tests that stood here checked that the server could tell sessions apart
by their connection. Passing the session's number on each call removed the need.