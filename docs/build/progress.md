# Build progress

The tracker for the build until the portal can track itself. It follows the
[build plan](plan.md).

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
- [ ] S0-07 Skills `/lead` and `/handoff` for this project, working on files. Written
  on 2026-12-04; `/lead` has not been used yet, so it is not checked

## Slice 1: sessions and work

Decisions to take first:

- [ ] S1-D1 How the MCP server knows the session after the lead. The design says the
  server remembers it. The MCP SDK can do that, but what it remembers is lost when the
  portal restarts. The other way is for each call to pass the session number.
- [ ] S1-D2 Whether to add the TypeScript compiler as a development-only dependency. Node
  runs TypeScript files without checking the types.
- [ ] S1-D3 Where the REST addresses sit. The design writes them as `/projects/...`, and
  the pages need addresses of that shape too. A prefix such as `/api` for REST would keep
  them apart.
- [ ] S1-D4 How the local port is protected. The first version has no login, so a web
  page open in the human's browser could try to post to the portal. Listening on
  `127.0.0.1` only, checking the request's host, and accepting only JSON on writes would
  close that.

Built:

- [ ] S1-01 The event log in SQLite, add-only
- [ ] S1-02 State worked out from the log: projects, items and their statuses
- [ ] S1-03 Notes on items
- [ ] S1-04 Sessions: the lead and the briefing
- [ ] S1-05 Claims: one at a time, refused when held, create and claim in one step
- [ ] S1-06 Finish: closing note, and the cause when the item is a defect
- [ ] S1-07 Handoff: three sections with a size limit; marks items done; ends the session;
  "left" is kept as a note on the unfinished item
- [ ] S1-08 Dead sessions: 30 minutes of silence, and coming back
- [ ] S1-09 The REST addresses for all of the above
- [ ] S1-10 The MCP tools `lead`, `claim`, `finish`, `defect`, `look_up` by id, `handoff`
- [ ] S1-11 The portal's two skills and the MCP registration, with this repository
  registered
- [ ] S1-12 Automated tests for the rules of the record

Done when:

- [ ] S1-C1 A session in this repository takes the lead, claims an item, finishes it and
  hands off
- [ ] S1-C2 The next session's briefing shows that handoff
- [ ] S1-C3 A second session is refused a claim that is held
- [ ] S1-C4 A session silent for 30 minutes is found dead, and comes back when it calls
  again

To test:

- [ ] S1-T1 Each Claude Code session has its own MCP connection
- [ ] S1-T2 A sub-agent's calls arrive on its session's connection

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

## Slice 3: the pages

Built:

- [ ] S3-01 Projects page
- [ ] S3-02 Project page
- [ ] S3-03 Quality page, with the three trend charts
- [ ] S3-04 Item page
- [ ] S3-05 Session page

Done when:

- [ ] S3-C1 Each page shows this repository's own sessions and items correctly in a
  browser, including a stretch with no data and an item marked as mixed

## Slice 4: search, rare changes and setup

Built:

- [ ] S4-01 Text search in `look_up` and REST
- [ ] S4-02 The `manage` tool
- [ ] S4-03 The order of open work
- [ ] S4-04 Archiving
- [ ] S4-05 The setup guide

Done when:

- [ ] S4-C1 An agent in a different repository sets it up from the setup guide alone, and
  takes the lead there

## Defects

None yet.

| Id | What is wrong | Found on | Cause item | Status |
| --- | --- | --- | --- | --- |
