# Handoff

Date: 2026-12-05

## Done

- S1-09, S1-10 and S1-11: every item to build in slice 1 is built. `npm test` passes with
  346 tests.
- The portal runs: REST under `/api` and the six MCP tools at `/mcp/{project}`. What each
  takes and answers is in `docs/design/api-and-mcp.md`, under "Settled while building".
- This repository is registered: `.mcp.json`, and the project `AP` in `data/portal.sqlite`.
- The `reviewer` ran on slice 1. It found one fault, D-01, which is fixed.

## Left

- **Next:** the checks S1-C1 to S1-C4. Ask the human before starting. They need the portal
  running (`bash tools/start-portal.sh`) and the `agents-portal` server approved.
- This repository's `/lead` and `/handoff` still work on files. For the checks, follow
  `templates/skills/` by hand with the portal's tools. If the tools are missing, say so.
- When the checks pass: replace the two skills, load the open items into the portal and
  retire the tracker. The steps of this build in today's `/lead` need a home first.
- From the review, not acted on: `Claims` and `Handoffs` each build their own
  `FinishRules`; who holds a work item is looked up in three places; the API filters the
  log by time itself; `Claims.finish` alone refuses a dead session.
- `main` was pushed on 2026-12-05, this handoff included, because the human asked. Push
  only when asked.

## Learned

- `data/portal.sqlite` is the real record now. `PORT` changes the port, not the file, so
  never try the portal out against it. Use a database in memory, as `test/api/portal.ts`
  does. A `lead` through the tools opens a real session.
- Claude Code loads MCP tools when a session starts. `claude mcp get agents-portal` shows
  whether the server is approved.
- Opus built S1-09 and S1-10 in one round each. Both reports listed what did not fit, and
  the reviewer still found D-01 in wording that a test had pinned.
- On REST, a fault of the portal itself is a plain 500, not a JSON refusal.
