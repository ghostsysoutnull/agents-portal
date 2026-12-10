# Design: cost and time capture

Status: agreed on 2026-12-04.

Part 3 of the design. It says how cost and time reach the portal without the agent
spending tokens to report them. It builds on [the records](records.md) and
[the session exchange](session-exchange.md).

## The pieces

The first version has three pieces for a session, and a fourth for the repository, the
repository script, below "No hooks":

| Piece | Where it lives | What it does |
| --- | --- | --- |
| The skills, `/lead` and `/handoff`, and since AP-127 `/retrospective` | In the repository | Start and end a session. `/lead` passes the Claude Code session id to the portal. Since AP-127 a third, `/retrospective`, runs a retrospective. |
| The MCP server | Registered in the repository | Carries the agent's calls: lead, claim, finish, handoff. |
| Claude Code's telemetry stream | Switched on once per machine | Reports every model request and tool run to the portal. |

**No hooks.** Decided on 2026-12-04, to keep the first version simple. Nothing watches a
session from outside; the portal knows a session by its calls and its telemetry.

**The repository script joins the pieces.** Added on 2026-12-05, with AP-65.

| Piece | Where it lives | What it does |
| --- | --- | --- |
| The repository script and its git hook | In the clone's git folder, put there by the script's `install` | Tells the portal of each commit and each push, and where the branches stand. Since AP-94, a commit's id leads to the commit on GitHub, also the web address of each remote on GitHub. |

- **"No hooks" is narrowed to hooks that watch a Claude Code session.** It still holds for
  those. Since AP-263 one thing watches a session from outside, at the human's word: the
  status line script of the machine, which sends the share of the context used.
  [How full a context is](human-and-context.md), "The context", has it.
- **The git hook `reference-transaction` is the one exception.** It watches the
  repository, not a session, and the agent does nothing for it.
- [Commits and pushes](commits-and-pushes.md) has the script's rules, under "The
  repository script and its hook".

## Telemetry

Telemetry is a feature built into Claude Code, off by default. When it is on, the Claude
Code program sends small reports to an address. The model never sees them, so they cost
no tokens. Reports are batched and sent about every 5 seconds.

### What the portal uses

| Report | When | What the portal takes from it |
| --- | --- | --- |
| Model request | After every request to the model | Session id, model, effort, tokens (input, output, cache), estimated cost, duration, and which sub-agent made it, if any. |
| Tool run | After every tool call | Tool name, duration, size of input and result in bytes. |
| Sub-agent finished | When a sub-agent ends | Its type and model. |

### Switching it on

Six settings, once per machine, in the human's own Claude Code settings:

```json
"env": {
  "CLAUDE_CODE_ENABLE_TELEMETRY": "1",
  "OTEL_LOGS_EXPORTER": "otlp",
  "OTEL_EXPORTER_OTLP_PROTOCOL": "http/json",
  "OTEL_EXPORTER_OTLP_ENDPOINT": "<the portal's address>",
  "OTEL_LOG_TOOL_DETAILS": "1",
  "OTEL_LOG_USER_PROMPTS": "1"
}
```

**The sixth setting, `OTEL_LOG_USER_PROMPTS`, makes Claude Code send the text of the
prompts; [human and context](human-and-context.md) says what the portal keeps.**

**The fifth setting gives the sub-agents their names.** Added on 2026-12-05, with AP-42
and agreed by the human. Without it the portal still works, and shows every sub-agent
that a repository defines as `custom`. "The names of sub-agents" below says what the
setting sends.

Claude Code ignores these in a repository's settings, so a repository cannot switch
telemetry on. An agent can add them to the human's settings when the human allows it.

## From reports to records

- **Matching a session:** `/lead` sends the Claude Code session id. Every report carries
  the same id, so the portal attaches the report to that session.
- **Which reports count:** those made between a session's lead and its handoff. Reports
  made before the lead or after the handoff, or from sessions that never took the lead,
  are dropped.
  Telemetry is on for the whole machine, so reports from unrelated projects arrive too.
- **Runs:** a report with no sub-agent belongs to the session's main run. A report that
  names a sub-agent belongs to that sub-agent's run, which begins with its first report.
- **Usage:** each model request becomes one usage entry on its run, with its model and
  effort.
- **Work items:** a report belongs to the item the session held when the report was made.
  With no claim, it stays with the session as unassigned.

## Time

- **Elapsed time** of an item runs from its creation to its being marked done.
- **Agent working time** is the clock time during which at least one model request or
  tool run was under way. Sub-agents working at the same moment are not counted twice.
- **Waiting** is the rest of the time inside a claim: elapsed time in the claim minus
  working time. It is one total. Showing waiting on a human apart comes later, as the
  scope says.

## Cost

- **Tokens** are exact, and are kept apart by kind: input, output and cache.
- **Money** is Claude Code's own estimate at list prices. The portal shows it marked as an
  estimate, next to the tokens. On a subscription it is not what the human pays.

## The portal's own overhead

The portal measures every call of its MCP tools as it answers it: the size of the call's
input and of its result, in bytes. It converts bytes to tokens by a fixed ratio and shows
the total as a share of the session's tokens.

Changed on 2026-12-05, with AP-7. Until then the sizes were to come from the tool run
reports. Those cannot tell the portal's calls apart: Claude Code reports every MCP tool
run under the name `mcp_tool`, whichever server it called.

This is an estimate and it runs low. It leaves out the portal's tool definitions and the
cost of the model re-reading its context after each call.

## Dead sessions

- **Sign of life:** any call from the session, and any report with its session id that
  the portal takes. A share of the context that the status line script sends is not one. A report it drops, such as a prompt that is a turn of the session's
  own, is not one.
- **Dead:** 30 minutes with no sign of life and no handoff. The claim ends at the last
  sign of life. The limit is fixed; there is no setting for it.
- **No exit detection.** A session that is closed without a handoff is found by the same
  rule.
- **A long tool run** sends its report only when it ends. A session that runs one tool for
  more than 30 minutes is taken for dead and comes back when the report arrives.

## Missing data

When telemetry is off, or the portal was not running, sessions work as usual and the
reports for that time are lost. The portal shows "no data" for such a stretch, never
zero.

## Limits

- **Claude Code only.** Other agents need their own way to report. That comes later.
- **One address.** Claude Code sends telemetry to one place. If the human sends it
  elsewhere too, the portal has to forward it.

## Settled while building

Settled on 2026-12-05, with the intake (AP-4). The reports were read from a real session
of Claude Code 2.1.337, with one sub-agent.

**The intake**

- **Its address is `POST /v1/logs`,** at the portal's root and not under `/api`. Claude
  Code adds `/v1/logs` to the address it is given, so the setting
  `OTEL_EXPORTER_OTLP_ENDPOINT` is `http://127.0.0.1:4270`.
- **The same door as REST:** the host check and JSON only. Claude Code's reports pass
  both.
- **A batch of reports is answered with `{}` and 200,** whatever was dropped from it, so
  that Claude Code never sends a batch twice. A body that is not a batch of reports is
  refused with 400.
- **The reports of a batch are recorded together:** all their events, or none. A dead
  session's coming back is recorded before them, on its own, as on a call.

**The reports**

A batch is OTLP logs as JSON. Each report is one log record, and its attributes say what
it is. Every report carries `session.id`, the Claude Code session id, and
`event.timestamp`, when it was made.

| Report | `event.name` | What the portal takes |
| --- | --- | --- |
| Model request | `api_request` | `model`, `effort`, `input_tokens`, `output_tokens`, `cache_read_tokens`, `cache_creation_tokens`, `cost_usd`, `duration_ms`. From a sub-agent, also `agent_id` and `agent.name`, its type. |
| Tool run | `tool_result` | `tool_name`, `duration_ms`, `tool_input_size_bytes`, `tool_result_size_bytes`. From a sub-agent, also `agent_id`. |
| Sub-agent finished | `subagent_completed` | `agent_id`, `agent_type`, `model`. |
| Prompt | `user_prompt` | Since AP-262: `prompt`, of which the portal reads only how it begins and keeps nothing. [When the human last spoke](human-and-context.md), "The prompts", has the rules. |

- **Every other report is dropped.** Claude Code sends many more kinds, such as tool
  decisions and loaded plugins. Since AP-262 a prompt's report is taken, and one that is
  a turn of the session's own is dropped.
- **A report that lacks something the portal takes is dropped,** and the rest of its
  batch is kept. The effort and the sub-agent may be missing.
- **Nothing else is kept.** Every report names the human, with their email and account.
  The portal does not record them.
- **A whole number may come as a number or as text,** since OTLP allows both. A tool
  run's numbers come as text. The cost comes as a number.

**Which session a report belongs to**

- **The session opened last with the report's Claude Code session id,** in whichever
  project. A second `/lead` in one Claude Code session opens a second session, and the
  reports follow it.
- **A report made before its session handed off is recorded, whenever it arrives.** Claude
  Code sends its reports about every 5 seconds, so the last ones of a session arrive
  after its handoff. Changed on 2026-12-05, with AP-39: until then every report that
  arrived after the handoff was dropped, and with it the model request that asked for
  the handoff.
- **A report made at the moment of the handoff or after it is dropped,** even if an older
  session with the same id never handed off. So the model request that reads the
  handoff's answer is not counted. The time is the report's own.
- **A late report is recorded as done by its session, and the session stays ended.**
  Nothing brings it back.
- **A session that has handed off shows no sign of life any more.** An event recorded for
  it after its handoff, such as a late report, is not one: its last sign of life stays
  its handoff, and it is not found dead later.
- **Work under way at the handoff is not cut to it.** Its report is made after the handoff
  and is dropped whole, the `handoff` call's own tool run included. At the lead it is the
  other way round, since there the report is made inside the session.
- **Reports made after the handoff count as reports with no session,** in the answer and in
  the log, as before. A batch may hold both: late reports recorded for the session, and
  later ones with no session.
- **A late report belongs to the claim that held when it was made,** as every report does:
  a claim that the handoff ended held up to the handoff.
- **When a new session was opened with the same id before a late report arrived,** the
  report is dropped, as made before that session's lead.
- **A report made before its session took the lead is dropped.** The time is the
  report's own. This drops the model request that asked for the `lead` call.
- **A report of a live session is its own sign of life.** No `session-seen` is added.
- **A report of a dead session brings it back,** as a call does: the session gets its
  work item back when no other session took it.

**The kinds of event** are in [the records](records.md): one for each of the three
reports. The time an event is recorded is when the report arrived. The time the report
was made is in its details, as `madeAt`.

**Runs and usage**

Settled on 2026-12-05, with AP-5.

- **A session's main run** starts when the session takes the lead and finishes at its
  handoff. It is there even when no report came.
- **A sub-agent's run** begins with its first report, of any of the three kinds. It
  starts when what that report describes started: the report's time minus its duration.
  It finishes when Claude Code reports that the sub-agent ended.
- **A sub-agent's type** comes from the first report that names it. A tool run names the
  sub-agent's id only.
- **A usage entry** is one model request: when it was made, model, effort, tokens by
  kind and estimated cost.
- **Its work item** is the one its session held at the time the report was made, not
  when it arrived. A claim holds from the moment it was recorded to the moment it ended.
  A claim that ended because its session fell silent ended at the last sign of life.
- **So the model request that asks for the `claim` call is unassigned,** and the one
  that asks for `finish` belongs to the work item.
- **Totals are by model and effort:** the number of requests, the tokens by kind and the
  estimated cost. Usage with no effort has a total of its own.

**Time**

Settled on 2026-12-05, with AP-6.

- **A model request or a tool run was under way** from its report's time minus its
  duration to its report's time.
- **Working time is the time at least one of them was under way.** Stretches that overlap
  are counted once: a sub-agent beside the main agent, and the Agent tool run that holds
  a sub-agent's work.
- **A run's working time** is the time its own requests and tool runs were under way.
- **A session's working time** is the time any of its runs was working, from its lead on.
  Work under way when the session took the lead counts from the lead.
- **A work item's working time** is the working time of the sessions that held it, inside
  their claims. Work under way when a claim began or ended is cut at that moment.
- **Waiting** is the time inside the claims minus the working time inside them. A claim
  that is still held is counted up to now. A claim that ended because its session fell
  silent is counted up to the last sign of life.
- **A session's unassigned working time** is its working time outside its claims.
- **Elapsed time** is only there once the work item is done.
- **A stretch with no reports inside a claim counts as waiting** until AP-9 tells "no
  data" apart.

**The portal's own overhead**

Settled on 2026-12-05, with AP-7.

- **Every call of an MCP tool that names or opens a session is measured,** one the
  portal refuses included, since the agent reads the refusal. A call whose session does
  not exist is not.
- **A call whose input does not fit is not measured.** It is refused before the tool
  runs, as it is not logged either.
- **A call through REST is not measured.** REST is the door of humans, scripts and pages.
- **The input** is the call's arguments as the tool receives them, as JSON: after the
  check, so with what was left out filled in. **The result** is the text the tool
  answers. Both are counted in bytes.
- **Claude Code's own reports agree on the input,** byte for byte, on a real session. For
  the result they give 27 bytes more, and one more for each line break: they count the
  text as JSON, inside its wrapping. The portal counts the text the agent reads.
- **The measure is recorded once the call is answered,** as an event of its own,
  `tool-call-measured`, done by the session.
- **It is not a sign of life.** Of the events of a session that has not handed off, only
  it and, since AP-263, `context-reported` are not: [records](records.md) has both. The call's own sign
  of life comes before it. A call refused before its sign of life leaves a dead session
  dead, so that its next call brings it back and tells it so.
- **The handoff's own call is measured after the handoff.** It counts, and the session
  stays ended.
- **4 bytes make one token.** The estimate is the bytes of input and result together,
  divided by 4 and rounded up.
- **The share** is the estimated tokens over the session's tokens: all four kinds, of
  all its runs. A session with no usage has no share, since its tokens are not known.
- **Overhead is a session's.** It is not split over work items.

## Tested while building

The Claude Code documentation does not settle these. They were tested on 2026-12-05, on
Claude Code 2.1.337, by sending the reports of small real sessions to a server that wrote
them down.

| Work item | Question | Answer |
| --- | --- | --- |
| AP-13 | Does a resumed session keep its session id? | Yes. The reports of the resumed session carry the same id. |
| AP-14 | Does compaction change the session id? | No. The id is the same before and after. |
| AP-15 | Are the last reports sent when a session is killed? | Yes after Ctrl+C, a plain kill or a closed terminal. No after a hard kill. |
| AP-16 | Does a report's time mark the end of the request or tool run? | Yes. Its start is that time minus the duration. |
| AP-17 | Is the session id that `/lead` passes the one on the reports? | Yes. |

**How each was tested**

- **AP-13 and AP-14** in print mode: `claude -p --resume`, and `/compact` between two
  runs. A session resumed or compacted inside the terminal was not tested, and neither
  was `/clear`.
- **AP-15** by sending a signal during a tool run, before the next batch was due. After
  an interrupt, a terminate or a hang-up, Claude Code sent what it held within 50
  milliseconds. After a hard kill (`kill -9`) nothing more came, so up to about 5 seconds
  of reports are lost. They are missing cost, and do not show as "no data".
- **AP-16** on three reports. Each one's time minus its duration is the time of what
  came before it: the prompt, or the decision to run the tool.
- **AP-17** with a skill that answers with the session id written into its text.

**Also seen**

- **`event.sequence` starts again at 0 when a session is resumed.** So it cannot tell
  whether a report came twice.
- **Claude Code reports the decision to run a tool,** as `tool_decision`, before the tool
  runs. For the Agent tool it comes before the sub-agent's first report. It carries no
  sub-agent id or type. The portal does not take it yet.
- **An Agent tool run is not the sub-agent's working time.** When the sub-agent runs in
  the background, the tool run ends at once.
- **Compaction has a report of its own,** `compaction`. The portal does not take it.

- **Every MCP tool run is reported under the name `mcp_tool`,** with no server name.
  Seen on 2026-12-05, with AP-7. So a run's last tool run reads `mcp_tool` for any MCP
  tool. `OTEL_LOG_TOOL_DETAILS=1` does not change that name. It puts the server's and
  the tool's names inside other attributes, which the portal does not read.

**The names of sub-agents**

Added on 2026-12-05, with AP-42. Tried on Claude Code 2.1.337, with the same small
session run with the setting and without it.

- **Without `OTEL_LOG_TOOL_DETAILS=1`, an agent that a repository defines is named
  `custom`** on its model requests and on the report of its end. Agents built into
  Claude Code keep their names. Claude Code's documentation says so, and that no other
  setting changes it.
- **With the setting, both reports carry the real name,** such as `checker`, and the
  portal records it as the run's type with no change to its code.
- **Nothing else the portal takes changes.** The same reports were recorded, 10 of 10,
  with none dropped, and the overhead was worked out as before.
- **What the setting adds to the reports:** the input of each tool run, such as a Bash
  command or the prompt given to a sub-agent, cut by Claude Code to about 4,000
  characters. The largest batch grew from 30,055 to 30,804 bytes.
- **The portal keeps none of it.** It reads only the attributes it names, and the rest of
  a report is dropped. The reports go to the portal's own address on the same machine.
- **The human's prompts and the model's answers are not sent** with this setting. They
  arrive as `<REDACTED>`, as before.
- **A sub-agent that is sent back keeps its id,** so its later reports join the same run.
  Seen in the real record on 2026-12-05: three sub-agents had two reports of their end
  under one id. [Review findings](review-findings.md) rest on it for rework.

**A sub-agent at work again after its end.** Added on 2026-12-07, with AP-158: until
then a sub-agent that was sent back read as finished at its first end while it worked
again, and the line of its second end counted from its first start.

- **A sub-agent's run is finished** when its latest end was made at or after its last
  report. A report made after its latest end means it is at work again: its run has no
  `finishedAt` until it ends again, and then `finishedAt` is that end.
- **Whether work came after an end is read by the time each report was made,** not by
  when it arrived, as the run's last report is.
- **A run at work again has `startedAgainAt`:** the start of the earliest stretch of work
  that it reported after its latest end, and the end itself when that stretch began
  before it. A run that is finished, or that never ended, has none.
- **"Running for" counts from `startedAgainAt`** when the run has one, on the runs table
  and under "At work on it now". The run's `startedAt` stays its first start, and its
  clock time on the runs table is still that start.
- **Each end has its own line in the feed,** as before. Its "ran for" counts from the
  start of the stretch it ends: the run's `startedAt` for its first end, and for each
  later end the start of the earliest stretch of work reported after the end before it
  and at or before this end, and the end before when that stretch began before it.
  A first end with no work reported before it reads "finished", as before. A later end
  with no work reported between the end before and itself counts from the end before.
- **The runs table still counts "ran" from the run's `startedAt` to its `finishedAt`,**
  the time that passed, so for a sub-agent sent back it holds the time it waited.
  The feed's line of each end counts only the stretch it ends.
- **A run at work again has a line of its start in the feed,** at its `startedAgainAt`,
  told as the line of a sub-agent's start is.
- **A sub-agent's run with no end after its last report finishes when its session hands
  off,** at its last report: one at work again that never ended again, and one that never
  reported an end at all. An end reported later, made before the handoff, is still its
  end. It is the first half of "A sub-agent that never reports its end reads as running
  until its session hands off or is found dead" in [the pages](pages.md). The second
  half is not built: the runs do not know of a session found dead, and it can come back.
  Settled after the review of AP-158's code: the one run of the real record at work
  again after its end, a developer of session 25 on AP-96, never ended again, and read
  "running for 31 h".
  The feed gets no line for such a finish, since no end was reported: a run that never
  reported an end keeps its line of the start, and one at work again keeps the lines of
  its ends before.
- **The main run is not touched:** it ends with its session's handoff, as before.
- **Who reads it:** the runs table of the Item and Activity pages, "At work on it now"
  and the feed of the Activity page, and the `runs` of the answers. No count of rework
  or of time reads a sub-agent's end. Read in the code: `src/record/run-reading.ts`,
  `src/record/activity-feed.ts`, `src/pages/runs-table.ts` and
  `src/pages/runs-at-work-cell.ts`; the stretches of work are the run's `underWay`.

The sub-agent identifiers on reports need Claude Code 2.1.310 or later.
