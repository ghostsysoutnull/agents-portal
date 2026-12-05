# Handoff

Date: 2026-12-04

## Done

- S0-07: `/lead` and `/handoff` were both used for the first time, and worked.
- S1-D1 to S1-D4 are decided. They are written into the build plan and the API design.
- S1-T1 and S1-T2 are dropped, since S1-D1 removed the need. S1-00 is added.
- The build guidelines are agreed: `docs/build/guidelines.md`, for the lead only.
- Two sub-agents are defined: `.claude/agents/developer.md` on Sonnet, and
  `.claude/agents/reviewer.md` on Opus.
- The plan now says one commit for each work item, and adds Biome for development.

## Left

- **No source code is written.** The human chose not to start coding in this session.
- **`main` was pushed to `origin`** on 2026-12-04, because the human asked. Push only
  when asked.
- **Next:** S1-00, then S1-01. Ask the human before starting.
- S1-00 also writes `tsconfig.json` and Biome's configuration. The rules that tools can
  enforce live there and nowhere else.
- The `developer` and `reviewer` sub-agents have never run. Their first use is their
  check.

## Learned

- The human rejects a preference that only reduces moving parts. Weigh cost by model and
  the worth of a tool, and say what drives the choice.
- A rename to "ticket" and "milestone" was made and undone. The words stay; `CLAUDE.md`
  has the rule on names.
- A rule helps only where the agent that acts on it loads it. That is why the code rules
  are in the developer's definition and not in a doc.
- Sub-agent definitions added in the middle of a session were usable in that session.
- Only `docs/build/guidelines.html` was asked for. The other HTML copies are out of date.
