# Build guidelines

Status: agreed on 2026-12-04.

What the lead does to get a work item built, checked and reviewed. It follows the
[build plan](plan.md). The work items are in the [tracker](progress.md).

This doc is for the lead only. The rules for writing code are not here: they are in the
developer's definition, which Claude Code loads for every developer.

## Agreed choices

| Question | Choice |
| --- | --- |
| When tests are written | First for the rules of the record. With the code for the REST and MCP layers. |
| Formatting and lint | Biome, as a development-only dependency. |
| Commits | One local commit for each work item, once its checks pass. |
| Who writes the code | A developer sub-agent, from a brief written by the lead. On Sonnet by default; the lead may choose Opus, by the rule below. |
| Review and searches | A fresh reviewer sub-agent on Opus reviews each slice. Broad searches go to Claude Code's own Explore agent, on Haiku. |

"The record" is the event log and the state worked out from it, in `src/record/`. Its
rules are the ones the design states, such as one claim at a time, and a session being
dead after 30 minutes of silence.

## Who does what

| Role | Agent | Defined in | What it does |
| --- | --- | --- | --- |
| Lead | The main session, on Fable | This doc and the `/lead` skill | Talks to the human. Writes each work item's brief. Writes the failing tests for the record's rules. Reads every diff, runs the checks, ticks the work item and commits. |
| Developer | A sub-agent on Sonnet or Opus | `.claude/agents/developer.md` | Writes the code for one work item until the checks pass. |
| Reviewer | A fresh sub-agent on Opus | `.claude/agents/reviewer.md` | Reviews a whole slice before the human sees it. Changes nothing. |

Developers run one at a time, because the work items of a slice build on each other.
Sub-agents save cost here, not time.

Rules that a tool can enforce live in the tool's configuration, `tsconfig.json` and
Biome's, and nowhere else.

## The developer's model

Agreed on 2026-12-04. The developer's definition names Sonnet. The lead starts a developer
on Opus only in these two cases:

- **The developer writes its own tests for the work item.** These are the REST and MCP
  layers, where no test of the lead's fixes the behaviour first.
- **Sonnet's first round came back wrong on the rules.** The next round goes to a new
  developer on Opus, with the same brief and the reason. A fault of style does not count.

The commit names the model that wrote the code, so that defects can later be compared by
model.

## How one work item is built

1. **The lead reads** the design doc the work item needs.
2. **For a work item in `src/record/`, the lead writes the failing tests first.** They
   follow the "Tests" rules in the developer's definition.
3. **The lead writes the brief** and starts one developer.
4. **The developer writes the code** until `npm test` passes, then reports.
5. **The lead reads the whole diff and runs `npm test` itself.** The developer's report
   is not proof.
6. **What is wrong goes back to the same developer,** with the reason. The lead fixes
   only what takes a few lines.
7. **The lead ticks the work item and commits.**

## The brief

A developer knows its own rules already. The brief adds only what changes from one work
item to the next:

- the work item's id and what "done" means for it;
- the design docs to read, by path;
- the files it may change;
- the tests the lead wrote for it, if any.

## Commits

- One local commit for each work item, once `npm test` passes.
- The message starts with the work item's id, for example `S1-03: notes on items`.
- The message ends with a line naming the developer's model, for example
  `Developer: sonnet`.
- Only the lead commits. Nothing is pushed.

## Review

At the end of each slice, before the human sees it:

1. The lead starts a fresh reviewer with the slice's commits and the design docs. It does
   not pass its own opinion of the code.
2. The lead checks each finding before acting on it.
3. A fault in a ticked work item is a defect. It goes into the tracker's defects table
   with the work item that caused it, and is fixed before the slice is shown.
