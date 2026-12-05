# Build progress

The tracker for the build until the portal can track itself. It follows the
[build plan](plan.md) and the [build guidelines](guidelines.md).

## How to use it

- **Tick an item** only when it is done and checked.
- **Put the item's id in commit messages,** for example `S1-03: notes on items`.
- **A defect** is something wrong found in an item that was already ticked. Add it to the
  defects list with the item that caused it.
- **This file retires** when slice 1 is done. The open items are then loaded into the
  portal, and this file is replaced by a pointer to it.

## Before the first slice

- [x] S0-01 Install Node 26 with nvm (`tools/install-node.sh`)
- [x] S0-02 Make the folder a git repository
- [x] S0-03 Create the private GitHub repository `agents-portal` and connect it as `origin`
- [x] S0-04 Add `package.json` and install the agreed dependencies
- [x] S0-05 Set git's name and email (the human)
- [x] S0-06 First commit: the docs and the tools
- [x] S0-07 Skills `/lead` and `/handoff` for this project, working on files. Both were
  first used on 2026-12-04 and worked

## Slice 1: sessions and work

Decisions to take first:

- [x] S1-D1 How the MCP server knows the session after the lead. Decided: `lead` answers
  with the session's number and every later call passes it. The server keeps nothing
  between calls.
- [x] S1-D2 The TypeScript compiler. Decided: added as a development-only dependency, and
  `npm test` checks the types.
- [x] S1-D3 Where the REST addresses sit. Decided: under `/api`, which leaves
  `/projects/...` for the pages.
- [x] S1-D4 How the local port is protected. Decided: listen on `127.0.0.1` only, check
  the request's host, and accept only JSON on writes.

The decisions are written into the [build plan](plan.md) and the
[API design](../design/api-and-mcp.md).

Built:

- [x] S1-00 Add the TypeScript compiler and Biome, and run both in `npm test`
- [x] S1-01 The event log in SQLite, add-only
- [x] S1-02 State worked out from the log: projects, items and their statuses
- [x] S1-03 Notes on items
- [x] S1-04 Sessions: the lead and the briefing
- [x] S1-05 Claims: one at a time, refused when held, create and claim in one step
- [x] S1-06 Finish: closing note, and the cause when the item is a defect
- [x] S1-07 Handoff: three sections with a size limit; marks items done; ends the session;
  "left" is kept as a note on the unfinished item
- [x] S1-08 Dead sessions: 30 minutes of silence, and coming back
- [x] S1-09 The REST addresses for all of the above. The addresses left to later items
  are listed in the [API design](../design/api-and-mcp.md)
- [x] S1-10 The MCP tools `lead`, `claim`, `finish`, `defect`, `look_up` by id, `handoff`
- [x] S1-11 The portal's two skills and the MCP registration, with this repository
  registered. The project is `AP`. This repository's own `/lead` and `/handoff` are
  replaced by the portal's when the slice is done
- [x] S1-12 Automated tests for the rules of the record, written first with each item
  above
- [x] S1-13 Two settings read at start, beside `PORT`: the silence limit, 30 minutes when
  not set, and the data file. Added on 2026-12-05 so that S1-C4 runs in minutes, on a
  second portal with a record of its own

Done when:

- [x] S1-C1 A session in this repository takes the lead, claims an item, finishes it and
  hands off. Session 1 did it with `AP-1`
- [x] S1-C2 The next session's briefing shows that handoff. Session 2's did
- [x] S1-C3 A second session is refused a claim that is held. Session 3 was refused `AP-2`,
  which session 2 holds
- [x] S1-C4 A session silent for 30 minutes is found dead, and comes back when it calls
  again. Checked with a limit of 2 minutes, on a second portal with a record of its own
  (S1-13). The 30 minutes themselves are checked by the automated tests, with a clock
  that is passed in

To test: nothing. S1-T1 and S1-T2 checked that the server could tell sessions apart by
their connection. S1-D1 removed the need, so both are dropped.

## Slice 2: cost and time

Built:

- [ ] S2-01 The telemetry intake
- [ ] S2-02 Runs and usage, for the main agent and each sub-agent
- [ ] S2-03 Working time and waiting
- [ ] S2-04 The portal's own overhead
- [ ] S2-05 The `totals` address
- [ ] S2-06 "No data" stretches

Done when:

- [ ] S2-C1 A real session's tokens appear by model and effort, and agree with Claude
  Code's own figures
- [ ] S2-C2 A sub-agent's run appears apart from the main agent's
- [ ] S2-C3 Cost and time land on the item that was claimed at the time

To test:

- [ ] S2-T1 Whether a resumed session keeps its session id
- [ ] S2-T2 Whether compaction changes the session id
- [ ] S2-T3 Whether the last reports are sent when a session is killed
- [ ] S2-T4 Whether a report's time marks the end of the request or tool run
- [ ] S2-T5 Whether the session id that `/lead` passes is the one on the reports. Claude
  Code's docs do not say, and `/clear` gives the reports a new one

## Slice 3: the pages

Built:

- [ ] S3-01 Projects page
- [ ] S3-02 Project page
- [ ] S3-03 Quality page, with the three trend charts
- [ ] S3-04 Item page
- [ ] S3-05 Session page, with the claims a session held before on its REST address

Done when:

- [ ] S3-C1 Each page shows this repository's own sessions and items correctly in a
  browser, including a stretch with no data and an item marked as mixed

## Slice 4: search, rare changes and setup

Built:

- [ ] S4-01 Text search in `look_up` and REST
- [ ] S4-02 The `manage` tool, with the REST addresses `edit`, `release` and `cause`
- [ ] S4-03 The order of open work
- [ ] S4-04 Archiving
- [ ] S4-05 The setup guide

Done when:

- [ ] S4-C1 An agent in a different repository sets it up from the setup guide alone, and
  takes the lead there

## Defects

| Id | What is wrong | Found on | Cause item | Status |
| --- | --- | --- | --- | --- |
| D-01 | A tool's answer to a session that came back said last, and in the present, that it holds its old work item again. That was wrong after a `finish`, a `handoff` or a claim on another work item. | 2026-12-05, by the reviewer | S1-10 | Fixed: the line comes first and says what happened before the call |
| D-02 | `SILENCE_LIMIT_MINUTES` was taken while the data file was the real one. Another limit reads the real record's past differently, and what a session then does adds events that the 30 minutes cannot explain. | 2026-12-05, by the reviewer | S1-13 | Fixed: the portal refuses to start with a silence limit unless `DATABASE_FILE` names another file |
| D-03 | A setting that is too large was taken at start and failed later: a port above 65535, and a silence limit so long that every read of a session threw. | 2026-12-05, by the reviewer | S1-13 | Fixed: `PORT` takes 1 to 65535 and `SILENCE_LIMIT_MINUTES` 1 to 1440, and the refusal names the variable |
