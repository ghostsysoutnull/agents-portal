# Build plan

Status: agreed on 2026-12-04.

How the first version is built. It follows the [scope](../scope/scope.md) and the five
design parts under `docs/design/`. Nothing is installed or built until this plan is
agreed.

## Decisions

Agreed on 2026-12-04.

| Question | Decision |
| --- | --- |
| Where it runs | On the human's machine, as one process started with one command. It serves REST, MCP, the telemetry intake and the pages. |
| Language | TypeScript on Node. |
| Storage | One SQLite file. |
| Order | Four slices, each usable when done. |
| Session on MCP calls | `lead` answers with the session's number and every later call passes it. The server keeps nothing between calls. |
| Type checking | The TypeScript compiler is a development-only dependency. `npm test` checks the types before it runs the tests. |
| REST prefix | REST sits under `/api`. `/projects/...` is for the pages. |
| The local port | The portal listens on `127.0.0.1` only, checks the request's host and accepts only JSON on writes. |

## What this machine has

Checked on 2026-12-04.

| Tool | State |
| --- | --- |
| Node | 26.14.0, installed with nvm under `~/.nvm` by `tools/install-node.sh`. It runs TypeScript files directly. |
| System Node | 22.22.1, from Ubuntu's package, left alone. It cannot run TypeScript files, and a shell that has not loaded nvm still finds this one first. Load nvm with `export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"`. |
| npm | 11.21.3, from the nvm install. |
| SQLite | Node's built-in SQLite module works. No separate SQLite is needed. |
| Test runner | Node's built-in test runner works. |
| Git | 2.53.0. The project folder is not a repository yet. |

## Before the first slice

1. **Install Node's current long-term release with nvm,** in the human's home folder. It
   brings npm and runs TypeScript files directly, so there is no compile step. The
   system's Node is left alone. Done on 2026-12-04 with `bash tools/install-node.sh`.
2. **Make the folder a git repository.**
3. **Lay out the project:**

| Folder | What it holds |
| --- | --- |
| `src/record/` | The event log and the state worked out from it. |
| `src/api/` | The REST API. |
| `src/mcp/` | The MCP tools, as a thin layer over the API. |
| `src/telemetry/` | The telemetry intake. |
| `src/pages/` | The pages: the six of the first design, the Slice page and the Epic page. |
| `templates/` | The skills, three since AP-127, and the MCP registration that are written into a repository at setup. |
| `test/` | Automated tests. |
| `data/` | Empty: the record is `~/.local/share/agents-portal/portal.sqlite`, in no folder of code. Not kept in git. |

## Dependencies

Three, declared as the project's own:

- the official MCP SDK for TypeScript;
- Hono, a small web framework, with its adapter for Node;
- zod, for checking input.

The MCP SDK already brings Hono and zod, so declaring them downloads nothing extra.

Three more are for development only: the TypeScript compiler, which checks the types;
Node's type definitions (`@types/node`), which the compiler needs to check any import
from Node; and Biome, which formats and lints.

Everything else comes from Node itself: SQLite and the test runner. The pages are plain
HTML made on the server, and the three trend charts are drawn as SVG. There is no charting
library. Any further dependency is named and agreed before it is added.

## Commits

A local commit is made for each work item, once its checks pass, and pushed since
2026-12-05. The
[build guidelines](guidelines.md) say how the code is written, checked and reviewed.

## The slices

### Slice 1: sessions and work

- **Built:** the event log; projects, items, notes, claims, sessions and handoffs; the
  REST addresses for them; the MCP tools `lead`, `claim`, `finish`, `defect`, `look_up`
  by id, and `handoff`; the two skills; this repository registered on the portal.
- **Done when:**
  - a session in this repository takes the lead, claims an item, finishes it and hands
    off;
  - the next session's briefing shows that handoff;
  - a second session is refused a claim that is held;
  - a session silent for 30 minutes is found dead, and comes back when it calls again.
From this slice on, the work items of the build itself are kept in the portal.

### Slice 2: cost and time

- **Built:** the telemetry intake; runs and usage; the Activity page and its `activity`
  address; working time and waiting; the portal's own overhead; the `totals` address;
  "no data" stretches.
- **The Activity page is built here, ahead of the other pages,** right after runs and
  usage. Agreed on 2026-12-05: it lets the human watch the rest of the slice being built
  and checked. It is the work item `AP-32`.
- **Done when:**
  - a real session's tokens appear by model and effort, and agree with Claude Code's own
    figures for that session;
  - a sub-agent's run appears apart from the main agent's;
  - the Activity page shows, in a browser, a sub-agent of a real session starting and
    finishing;
  - cost and time land on the item that was claimed at the time.
- **Tested here:** the five facts at the end of [capture](../design/capture.md), under
  "Tested while building". All five were tested on 2026-12-05.

### Slice 3: the pages

- **Built:** the other five pages. The Activity page comes with slice 2.
- **Done when:** each page shows this repository's own sessions and items correctly in a
  browser, including a stretch with no data and an item marked as mixed.

### Slice 4: search, rare changes and setup

- **Built:** text search in `look_up` and REST; the `manage` tool; the order of open
  work; archiving; the setup guide.
- **Done when:** an agent in a different repository sets that repository up from the
  setup guide alone, and takes the lead there.

### The order of what is left

Agreed on 2026-12-05. The portal recorded much more than it showed, and the human could
not open a work item or see what the agents did to it. So what lets the human see comes
first. The slices keep what they build, and their work is taken in this order:

1. **Review findings:** the design was agreed on 2026-12-05. Then the real names of
   sub-agents in the reports (AP-42), the recording of findings (AP-36), and rework with
   the model of each side (AP-43). Their totals (AP-44) come with step 6.
2. **The Item page (AP-21),** with the three checks on real use of slice 2 (AP-10 to
   AP-12), since the page shows the numbers they check.
3. **The Project page (AP-19).**
4. **Descriptions that stand alone (AP-41):** the address that edits a work item, pulled
   forward from slice 4, and the open work items rewritten so that the portal says what
   each one is.
5. **The Activity page, enhanced into a live dashboard (AP-40):** design with the human,
   then build. Its place after the two pages was the lead's proposal. The human started
   it on 2026-12-06, and agreed its design on a sample: a section "Work" at the top of
   the page. [The pages](../design/pages.md), "The section 'Work'", has it.
6. **Quality, together:** the rest of the totals address (AP-37 and AP-38), then the
   Quality page (AP-20).
7. **The rest:** "no data" stretches (AP-9), the Projects page (AP-18), the Session page
   (AP-22), the check of the pages (AP-23), and slice 4.

Slices 2 and 3 are mixed by this, so the review of the whole of slice 2 comes when its
last work item is done, not before the first page.

### Epics and slices

Agreed on 2026-12-05. [Epics and slices](../design/epics-and-slices.md) is built before
step 5 above, the Activity page as a live dashboard: the human asked for it first.

By that design's meaning, the four slices above are mostly epics: they group the work by
what it is for, and two of them ended in nothing the human could see. They keep their
names here, as the record of how the build was planned. The four below are slices in the
design's meaning: each ends in something the human sees on a page.

| Order | Slice | What is built | Done when |
| --- | --- | --- | --- |
| 1 | You see this build's slices on the Project page, each with its work items and how far it is | Slices in the record: create, edit, place a work item, set the order. The Project page's "Slices" section, and its open work listed under its slice. The Slice page. This build's own work items placed in slices. | The Project page lists this build's slices in order with their counts. A Slice page opens with its description and its work items. A work item's page names its slice. |
| 2 | You see a slice checked and closed by an agent, and sessions led by slices | The close and the reopen. The briefing's lines. The tools' new fields. The `manage` tool (AP-25), with the actions for slices. | A new session's briefing names the slice under way. An agent closes slice 1 by itself, and its page shows the closing note and where to see each thing. |
| 3 | You see what the work is for: epics on the Project page, and a page for each | Epics in the record. The Project page's "Epics" section. The Epic page. This build's work items placed in epics. | The Project page lists this build's epics with their counts. An Epic page opens. A work item's page names its epic. |
| 4 | You read what a slice and an epic cost | The figures on the Slice page and the Epic page: tokens, money, time, defects caused, faults caught and rework. | A real slice of this build shows its sums, with "no data" counted and not shown as zero. |

- **Slice 1 is built without slices on the portal,** since the portal has none yet. Its
  slices are created and its work items placed through REST. From slice 2 on, the
  portal's own slices lead the work.
- **AP-49 is the scope and the design only.** Each slice above has work items of its
  own, created when the slice before it is done. Slice 1's are AP-50 to AP-53.
- **Commits and pushes on the pages** were asked for by the human on 2026-12-05. Their
  scope and design were agreed on that day, and they are built next, before slice 2
  here: "Commits and pushes" below.
- **Slice 3 here, epics, is built before slice 2,** the close of a slice. The human chose
  it on 2026-12-05, in session 13: epics have more value to the human now, and nothing
  in them needs the close. On the portal it is slice 7, and its work items are AP-78 to
  AP-81. Naming an epic in the MCP tools stays with slice 2 here, with the tools' other
  new fields.
- **Each of these slices is checked as the design says:** the lead, or a tester it
  starts, goes through what "Done when" lists on the running portal.

### Commits and pushes

Agreed on 2026-12-05. [Commits and pushes](../design/commits-and-pushes.md) is one slice,
slice 14 on the portal, "You see a project's commits and pushes, and what is not pushed
yet". It is built after the first slice of epics and slices and before the second: the
human chose to finish it once its design was agreed. Its work items, in the order they
are built:

| Work item | What is built |
| --- | --- |
| AP-63 | The record: the state of a repository is taken, commits and branches are recorded, and each commit reads as pushed, not pushed or no longer on a branch. |
| AP-64 | The record: a push, the work items a commit names, its session, and commits in the answers of a work item, a project and the feed. |
| AP-65 | The repository script and its git hook, the step in the setup guide, and this build's own repository set up with its commits from before brought in. |
| AP-58 | The pages: the feed's lines, the Project page's line and the Item page's "Commits" section. |

The slice is done when what its description lists under "Done when" is seen on the
running portal, on this build's own commits.

## How each slice is checked

- **Automated tests** for the rules of the record: claims, statuses, dead sessions, how
  cost and time reach an item, how a defect reaches its cause.
- **Real use:** each slice ends with the portal used on this repository, and the result
  shown to the human.
- **The slice as a whole:** each slice ends with a work item that reviews its commits and
  runs it on a copy of the real record, with the real clock. "Review" in the
  [build guidelines](guidelines.md) has the steps. Added on 2026-12-07, with AP-152.
- **Failures are reported as they are,** with the output.
