# Review of the agents' instructions

Status: for the human to choose from. Written on 2026-12-08, with AP-205. It changes
nothing: each change below becomes a work item once the human has chosen it.

The files reviewed are the ones an agent reads when it starts its work: `CLAUDE.md`, the
three skills, the four sub-agents' definitions and the
[build guidelines](guidelines.md). The design docs are left out: AP-153, each design doc
says once what the portal does now, has them.

## In short

- **`CLAUDE.md` is short in lines and heavy in words.** It has 77 lines, under the 200
  that Claude Code's docs advise. But 1,397 of its 1,911 words are the table of docs,
  whose rows have grown into a history of the build.
- **The build guidelines are the real weight.** They have 688 lines, 7,726 words and 114
  rules. No session loads them: the lead has to open them, and reads them in parts.
- **The skills and the sub-agents' definitions are in good shape.** Each is under the
  500 lines the docs advise for a skill, and each has one job.
- **Eight changes are listed below.** The first two take out about 2,400 words and
  change no rule.

## The figures

| File | Lines | Words | When an agent has it |
| --- | --- | --- | --- |
| `CLAUDE.md` | 77 | 1,911 | In every session, and in every developer, reviewer, tester and operator |
| `docs/build/guidelines.md` | 688 | 7,726 | Only when the lead opens it |
| `.claude/skills/lead/SKILL.md` | 210 | 2,184 | From `/lead` on, for the whole session |
| `.claude/skills/handoff/SKILL.md` | 98 | 966 | From `/handoff` on |
| `.claude/skills/retrospective/SKILL.md` | 105 | 1,182 | From `/retrospective` on |
| `.claude/agents/developer.md` | 173 | 1,614 | In every developer |
| `.claude/agents/operator.md` | 129 | 1,263 | In every operator |
| `.claude/agents/reviewer.md` | 70 | 594 | In every reviewer |
| `.claude/agents/tester.md` | 103 | 962 | In every tester |
| All nine | 1,653 | 18,402 | |

How three of them grew, at the end of each day:

| Day | Guidelines, lines | `CLAUDE.md`, words | `/lead`, lines |
| --- | --- | --- | --- |
| 2026-12-04 | 91 | 576 | 36 |
| 2026-12-05 | 488 | 911 | 143 |
| 2026-12-06 | 768 | 1,222 | 190 |
| 2026-12-07 | 619 | 1,582 | 197 |
| 2026-12-08 | 688 | 1,911 | 210 |

The guidelines fell once, on 2026-12-07, when retrospective 2 cut the lead's own check
from about 270 lines to 13. They have grown again since.

## What Claude Code's docs advise

Read on 2026-12-08 from `https://code.claude.com/docs/en/`, the pages `memory`, `skills`,
`sub-agents` and `best-practices`. The words in quotes are theirs.

- **`CLAUDE.md`, its length:** "target under 200 lines per CLAUDE.md file. Longer files
  consume more context and reduce adherence."
- **`CLAUDE.md`, what belongs in it:** "facts Claude should hold in every session: build
  commands, conventions, project layout, 'always do X' rules", and "Only write down what
  Claude can't find by reading the repo."
- **Every line costs:** "every line in it takes a little of Claude's attention on every
  task, whether it's relevant or not."
- **What a task needs only sometimes:** "For task-specific instructions that don't need
  to be in context all the time, use skills instead."
- **A path written in `CLAUDE.md` loads nothing.** Only a line with `@` before the path
  loads a file, and it loads at the start, so it saves no room.
- **A skill:** "Keep SKILL.md under 500 lines. Move detailed reference material to
  separate files." Its text is loaded when the skill is called, and then stays.
- **A sub-agent:** "each subagent should excel at one specific task". It is given
  `CLAUDE.md` too, unless its definition has `omitClaudeMd: true`.
- **A sub-agent's tools:** a limit set with `tools` or `disallowedTools` "is enforced by
  Claude Code rather than requested in a prompt".
- **Looking after them:** review these files "periodically to remove outdated or
  conflicting instructions". The docs name a command for it, `/doctor prompt-audit`,
  which was not tried for this review.
- **What the docs do not say:** how long a sub-agent's definition may be, how often to
  review, or anything on keeping a rule's history beside it.

## Where these files differ from the advice

**1. The table of docs in `CLAUDE.md` holds the build's history.** A row is meant to say
what a doc holds. The middle row has 46 words and the longest 131: "agreed on
2026-12-06; its start, takeover and reading built with AP-123, when one is due with
AP-124", and so on. Every session and every sub-agent is given all of it, and none of it
tells an agent what to do. Each doc has a status line of its own for this.

**2. The rules that every session needs are in a file no session is given.** How the
lead talks to the human and how it chooses work are in the guidelines, beside ways of
working that one kind of work item needs: a change of look only, the fast track, the
check of a slice, the restart of the portal. A lead reads the part it looks for. In the
session that wrote this review, the lead read the start of a session, choosing work and
committing, and spoke to the human before it had read "Talking to the human".

**3. The guidelines keep each rule's history beside the rule.** 49 lines say "Added on",
"Changed on" or "Until then", with the work item, the session and what the human said.
By a rough count, at least 1,060 of the 7,726 words are such history. Git and the portal
keep the same facts. A reason is worth keeping where a rule looks odd without it, in one
clause.

**4. The same rule is written in several files.**

- Questions to the human: `CLAUDE.md`, "Working together"; `/lead`, "Asking the human";
  the guidelines, "Talking to the human".
- One commit for each work item, and the push: the guidelines say it under "Agreed
  choices", "Commits" and "Committing and pushing".
- The shape of a text on the portal: 82 lines of `/lead`, the 356 lines of
  [the texts](../design/texts.md), the MCP server's own instructions, and 15 lines of the
  lead's own check.

**5. Three rules contradict each other, or no longer hold.**

- "What the human agreed is not shown or asked again", with no second look before the
  commit, stands beside "The human tests it before any push" in "A change of look only"
  and in "The fast track".
- `CLAUDE.md` asks for one phase at a time, with no build talk before the design is
  agreed, while the build has run for five days.
- "Several sessions at once" says that where its rules differ from another part of the
  doc, they hold. A doc that says so expects to contradict itself.

**6. Three sub-agents are told in words to change nothing, and can change anything.**
The reviewer and the tester "change nothing", and the operator "edits no file". None of
their definitions limits its tools.

**7. A script lives inside a doc.** The 15 lines of Python that read the newer handoffs
are in the guidelines, under "Handing off", to be copied and run.

## The changes, ranked by what each saves

| # | Change | What it saves | Work |
| --- | --- | --- | --- |
| 1 | Each row of the table in `CLAUDE.md` says in one line what its doc holds. The history stays in the doc's own status line. | About 1,000 words in every session and every sub-agent | Small |
| 2 | The guidelines lose each rule's history. A rule keeps a reason of one clause where it needs one. | About 1,100 to 1,500 words of the guidelines | Small |
| 3 | The guidelines are split by when a rule is needed: one short doc for what every session needs, and one doc or skill for each way of working. | The lead reads about 150 lines at its start, in place of parts of 688 | Medium |
| 4 | Each rule written in several files gets one home, and the others point to it. | About 100 lines, and no two versions of one rule | Medium |
| 5 | The three contradictions are settled, each by the human's choice of which rule holds. | No words; a lead no longer has to choose | Small |
| 6 | The reviewer, the tester and the operator lose the tools that write files, in their definitions. | No words; "changes nothing" is then enforced | Small |
| 7 | The script that reads the newer handoffs moves to `tools/`, and the doc names its command. | 15 lines | Small |
| 8 | The operator, and perhaps the tester, no longer get `CLAUDE.md`. | 1,911 words for each run, or about 900 after change 1 | Small, and to be tried first |

Changes 1 and 2 change no rule, so they can be done without any other choice. Change 3
is the one that answers "are they growing too much": it is where the growth is.

## What is fine as it is

- **The three skills.** The longest, `/lead`, has 210 lines, under the 500 advised.
- **The four sub-agents' definitions.** Each has one job and a description that says
  when to use it.
- **`CLAUDE.md`, "Working together" and "Every session".** They are 13 short rules, each
  one that holds in every session.

## What this review did not do

- **It did not measure whether agents follow a rule less as the files grow.** The record
  has no figure for that. The retrospectives judge single changes, not length.
- **The share of history is a rough count,** by the words that mark it. The stories that
  follow such a mark are not all counted, so the true share is higher.
- **`/doctor prompt-audit` was not run.** It may find more.
