# Handoff

Date: 2026-12-04

## Done

- The vision, the scope, the five design parts and the build plan are written and agreed.
  `CLAUDE.md` lists them.
- The machine is set up: Node 26 with nvm, the git repository, the private GitHub
  repository as `origin`, and the agreed dependencies (S0-01 to S0-04).
- The tracker, `docs/build/progress.md`, holds every item of the build with an id.
- The skills `/lead` and `/handoff` are written (S0-07). This handoff was made by
  following `/handoff` by hand.
- Git's name and email are set, and the first commit is made (S0-05, S0-06).

## Left

- **No source code is written.** Slice 1 has not started.
- **Nothing has been pushed.** The first commit is local, on `main`.
- **Next:** the four decisions S1-D1 to S1-D4, then S1-01.
- `/lead` has never been used. Its first use is its check; tick S0-07 if it works.

## Learned

- The human wants one step at a time, short replies and the simplest design that works.
  "No hooks" came from that. Ask before building, even after a plan is agreed.
- The MCP SDK (1.32.2) has a transport that fits Hono:
  `WebStandardStreamableHTTPServerTransport`, used as `transport.handleRequest(c.req.raw)`.
  Leaving out `sessionIdGenerator` makes it stateless. Tools are added with
  `McpServer.registerTool(name, { description, inputSchema }, callback)`.
- The HTML copies of the docs were asked for in the first session only. Git ignores them.
  `tools/md-to-html.py` makes them.
- The name stays Agents Portal. "Muninn" is kept for a logo, in the scope's Later table.
