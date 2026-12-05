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

## To test when building

The Claude Code documentation does not settle these.

1. Whether a resumed session keeps its session id.
2. Whether compaction changes the session id.
3. Whether the last reports are sent when a session is killed.
4. Whether a report's time marks the end of the request or tool run it describes.

The sub-agent identifiers on reports need Claude Code 2.1.310 or later.