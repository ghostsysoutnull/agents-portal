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
| `src/pages/` | The six pages. |
| `templates/` | The two skills and the MCP registration that are written into a repository at setup. |
| `test/` | Automated tests. |
| `data/` | The SQLite file. Not kept in git. |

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

A local commit is made for each work item, once its checks pass. Nothing is pushed. The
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

## How each slice is checked

- **Automated tests** for the rules of the record: claims, statuses, dead sessions, how
  cost and time reach an item, how a defect reaches its cause.
- **Real use:** each slice ends with the portal used on this repository, and the result
  shown to the human.
- **Failures are reported as they are,** with the output.
