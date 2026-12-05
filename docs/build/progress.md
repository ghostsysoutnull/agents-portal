# Build progress

Since 2026-12-05 the build's work items are on the Agents Portal, in the project `AP`.
This file was the tracker until slice 1 was done.

## Where to look

The portal must be running: [running the portal](../running/running.md) says how. The
Activity page shows what is happening now, and updates itself:
`http://127.0.0.1:4270/projects/AP/activity`. The other five pages come with slice 3.
Until then:

| What | Address |
| --- | --- |
| Open work items | `http://127.0.0.1:4270/api/projects/AP/items?status=open` |
| All work items | `http://127.0.0.1:4270/api/projects/AP/items` |
| The briefing a lead would get | `http://127.0.0.1:4270/api/projects/AP/briefing` |
| Handoffs, newest first | `http://127.0.0.1:4270/api/projects/AP/handoffs` |
| Sessions | `http://127.0.0.1:4270/api/projects/AP/sessions` |

An agent reads the same through `/lead` and the `look_up` tool.

## Where the build stands

- **Before the first slice, and slice 1:** done. All four checks of slice 1 passed on
  2026-12-05.
- **Slice 2:** under way. Done since 2026-12-05: the telemetry intake (`AP-4`), runs and
  usage (`AP-5`), the five facts about Claude Code (`AP-13` to `AP-17`), and the Activity
  page (`AP-32`), which the plan builds ahead of the other pages.
- **Slices 3 and 4:** open. The work items of slices 2 to 4 are `AP-4` to `AP-29`, and
  each carries its id of the tracker at the start of its title, such as `S2-01`.
- **`AP-30`** holds the review points of slice 1 that were not acted on.
- **`AP-33`** is about keeping reads fast as the log grows with reports.

The portal says which work items are open now.

## The tracker and the handoffs before the portal

Git keeps them:

- the tracker's last version, with the decisions `S1-D1` to `S1-D4` and the defects `D-01`
  to `D-03`: `git show 6a7ec42:docs/build/progress.md`
- the last handoff written to a file: `git show 6a7ec42:docs/handoff/handoff.md`
- the two skills that worked on files:
  `git show e52a790:.claude/skills/lead/SKILL.md` and
  `git show e52a790:.claude/skills/handoff/SKILL.md`
