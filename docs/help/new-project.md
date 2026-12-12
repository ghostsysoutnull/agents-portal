# A new project on the portal

The portal brings a project three skills and four small scripts. It brings no rule on how the
project is built: its agents, its tests and its way of working stay its own.

## The least a project needs

| You do | You get |
| --- | --- |
| Type `/lead` at the start of a session | The session shows on the Activity page, with its cost and its time. Without it the portal drops the session's reports. |
| Type `/handoff` at its end | The session ends, and the next one reads where things stand. Without it the session is shown as dead after 30 minutes of silence. |
| Nothing more | A project needs no work item, no epic and no slice. Cost and time then stay with the session, on no work item. |

Sub-agents the project defines show under their own names, once telemetry is set as the
setup asks.

## What the setup writes in the repository

| File | What it is for |
| --- | --- |
| `.mcp.json` | The registration of the portal's tools. |
| `.claude/skills/` | Three skills: `/lead`, `/handoff` and `/retrospective`. |
| `.claude/settings.json` | One setting and two permissions, for the title of the terminal's tab and the two scripts of `/lead`. |
| Two scripts in the clone's git folder | One tells the portal of commits and pushes. One makes worktrees. |

It writes no line in `CLAUDE.md`, defines no sub-agent and commits nothing.

## What the skills ask of the project's agents

[asked] is a line of a skill, which the project may cut. [refused] is the portal's own: a
call that breaks it is refused.

| What | Who holds it | Without it |
| --- | --- | --- |
| A work item is claimed before work starts on it | [asked] | Cost and time stay with the session. |
| Titles, descriptions and notes have fixed parts, such as `You get:` | [asked] | The pages show the text as it was written. |
| Each question to the human goes through the tool `ask` | [asked] | No question on Telegram or on a page. |
| A commit's message names its work item's id | [asked] | The commit is shown as naming no work item. |
| The agent stops when the portal does not answer | [asked] | The agent goes on, and nothing is recorded. |
| A retrospective runs when one is due: after 10 work items finished, or one defect that got its cause | [asked] | None runs, though the portal goes on saying that one is due. A retrospective changes the project's own instructions, and the human can say "not now" each time. |
| A title is one line | [refused] | |
| A section of a handoff has 1,000 characters at most | [refused] | |
| A defect is finished with its cause, or with "unknown" | [refused] | |

## Cutting what a skill asks

The skills are files of the repository, such as `.claude/skills/lead/SKILL.md`. Take the
line out.

When the setup runs again it writes the portal's skills over the project's, and names
each file that differed.

Keep the line `description` at a skill's top as it is: when it no longer names the Agents
Portal, the setup stops and writes nothing.
