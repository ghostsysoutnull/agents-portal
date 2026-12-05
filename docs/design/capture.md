# Design: cost and time capture

Status: agreed on 2026-12-04.

Part 3 of the design. It says how cost and time reach the portal without the agent
spending tokens to report them. It builds on [the records](records.md) and
[the session exchange](session-exchange.md).

## The pieces

The first version has three pieces and no more:

| Piece | Where it lives | What it does |
| --- | --- | --- |
| Two skills, `/lead` and `/handoff` | In the repository | Start and end a session. `/lead` passes the Claude Code session id to the portal. |
| The MCP server | Registered in the repository | Carries the agent's calls: lead, claim, finish, handoff. |
| Claude Code's telemetry stream | Switched on once per machine | Reports every model request and tool run to the portal. |

**No hooks.** Decided on 2026-12-04, to keep the first version simple. Nothing watches a
session from outside; the portal knows a session by its calls and its telemetry.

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

Four settings, once per machine, in the human's own Claude Code settings:

```json
"env": {
  "CLAUDE_CODE_ENABLE_TELEMETRY": "1",
  "OTEL_LOGS_EXPORTER": "otlp",
  "OTEL_EXPORTER_OTLP_PROTOCOL": "http/json",
  "OTEL_EXPORTER_OTLP_ENDPOINT": "<the portal's address>"
}
```

Claude Code ignores these in a repository's settings, so a repository cannot switch
telemetry on. An agent can add them to the human's settings when the human allows it.

## From reports to records

- **Matching a session:** `/lead` sends the Claude Code session id. Every report carries
  the same id, so the portal attaches the report to that session.
- **Which reports count:** those between a session's lead and its handoff. Reports before
  the lead, after the handoff, or from sessions that never took the lead are dropped.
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

The tool run reports give the size of every portal call: its input and its result, in
bytes. The portal converts bytes to tokens by a fixed ratio and shows the total as a share
of the session's tokens.

This is an estimate and it runs low. It leaves out the portal's tool definitions and the
cost of the model re-reading its context after each call.

## Dead sessions

- **Sign of life:** any call from the session, and any report with its session id.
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

- **Every other report is dropped.** Claude Code sends many more kinds, such as prompts,
  tool decisions and loaded plugins.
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
- **When that session has handed off, the report is dropped,** even if an older session
  with the same id never did.
- **A report made before its session took the lead is dropped.** The time is the
  report's own. This drops the model request that asked for the `lead` call.
- **A report of a live session is its own sign of life.** No `session-seen` is added.
- **A report of a dead session brings it back,** as a call does: the session gets its
  work item back when no other session took it.

**The kinds of event** are in [the records](records.md): one for each of the three
reports. The time an event is recorded is when the report arrived. The time the report
was made is in its details, as `madeAt`.

## To test when building

The Claude Code documentation does not settle these.

1. Whether a resumed session keeps its session id.
2. Whether compaction changes the session id.
3. Whether the last reports are sent when a session is killed.
4. Whether a report's time marks the end of the request or tool run it describes.

The sub-agent identifiers on reports need Claude Code 2.1.310 or later.