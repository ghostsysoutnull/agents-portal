# Agents Portal

A web portal where AI agents and humans run software projects together. The vision doc
says what it is and who it is for.

## Working together

- **Questions:** show them numbered, with lettered options. Put a ⭐ after the letter of
  the option you prefer, as in `A. ⭐ Yes`, and end with an option Z that selects all
  your preferences.
- **Samples, one at a time:** a sample of a look, on a page or on Telegram, goes to the
  human one at a time. Say in plain words what it shows and how it differs from the one
  before, and send the next only once the human has judged it.
- **One phase at a time:** vision, then scope, then design. Stay in the current phase
  until the user agrees it is done. No stack, setup or build talk before the design is
  agreed.
- **Names:** keep the words the docs already use, such as work item and slice. For
  anything new, use the usual word of the trade, such as developer. Do not make names up.
- **Work items:** an id such as `AP-7` tells the user nothing. Each time a work item is
  named to the user, say what it does and what the user gets from it. Never ask for a
  go-ahead on an id or a title alone.
- **Missing tools:** if a tool you try to use is not found, ask whether we can install it
  before going to a workaround.

## Every session

- Start with `/lead` and end with `/handoff`. Both work on the portal. This build's own
  steps at the start and the end of a session are in the build guidelines.
- Keep replies to the user short. Automate anything that would take them more than one
  command. Anything they would look up again goes in a doc, and the reply points to it.
- A file for the user to open, such as a sample or a picture, is named by its Windows
  path, which `wslpath -w <path>` gives.
- Answer every question in the user's message first.
- Stay inside the topic the user opened. Anything outside it gets one line at most, and no
  question.
- Save no memories for this project. Write the rule in the repo.
- No spaces in file or folder names. Use kebab-case, even when a skill asks for a spaced
  title.

## Docs

Documentation is folder based: every `.md` file other than this one lives under `docs/`,
in a folder per topic. The exceptions are skill files and sub-agent definitions, which
Claude Code requires at `.claude/skills/<name>/SKILL.md` and `.claude/agents/<name>.md`,
the skill templates under `templates/skills/`, and the readme, `README.md`, at the top of
the repository, where GitHub shows it.
This file is the index and holds nothing that a doc already says.
When a doc is added, moved or removed, update the table in the same change.
A row says in one line what its doc holds. Whether a doc is agreed or built, and its
history, are in the doc's own status line, not in the table.
When the user asks for the HTML of a doc, make it with `python3 tools/md-to-html.py <path>`,
for the doc and the docs it links to. Do not write a page by hand. The HTML sits beside the
`.md` file and is not committed.

| Doc | What it holds |
| --- | --- |
| [README.md](README.md) | For someone who opens the repository: what the portal is, what it needs, and how to install it |
| [docs/vision/vision.md](docs/vision/vision.md) | What the portal is, who it is for, the problem, the two pillars, the principles, and how the portal is shown to the world |
| [docs/scope/scope.md](docs/scope/scope.md) | What the first version includes, what comes later and what stays out, and what the public site and the public repository hold first |
| [docs/design/records.md](docs/design/records.md) | Design part 1: the event log, the kinds of event, the things recorded, claims, and how cost, time and defects reach a work item |
| [docs/design/session-exchange.md](docs/design/session-exchange.md) | Design part 2: lead and the briefing, claiming and finishing work items, handoff, dead sessions |
| [docs/design/capture.md](docs/design/capture.md) | Design part 3: the skills, the MCP server and Claude Code telemetry; how reports become cost and time; no hooks |
| [docs/design/api-and-mcp.md](docs/design/api-and-mcp.md) | Design part 4: the MCP tools, the three skills, the REST addresses, notes, search, setting up a repository |
| [docs/design/pages.md](docs/design/pages.md) | Design part 5: the pages and what each shows, the rules for every page, and how a path in a text links to its file on GitHub |
| [docs/design/review-findings.md](docs/design/review-findings.md) | Design part 6: what a review finding is, how it is recorded, rework, and where it is shown |
| [docs/design/texts.md](docs/design/texts.md) | Design part 7: the shape of every text an agent writes on the portal, and where the tools and the skills carry it |
| [docs/design/epics-and-slices.md](docs/design/epics-and-slices.md) | Design part 8: what an epic and a slice are, how a slice is checked and closed, how they are recorded, and where they are shown |
| [docs/design/commits-and-pushes.md](docs/design/commits-and-pushes.md) | Design part 9: how the portal learns of commits and pushes from git, what it keeps of them, the states of a commit, and where they are shown |
| [docs/design/telegram.md](docs/design/telegram.md) | Design part 10: how the portal reaches the human on Telegram: connecting, the switch on the Activity page, and the messages for what happens |
| [docs/design/telegram-questions.md](docs/design/telegram-questions.md) | Design part 11: questions and answers on Telegram: how an agent asks, how a tap or a reply answers, how the answer wakes the session that asked, and what is recorded |
| [docs/design/retrospective.md](docs/design/retrospective.md) | Design part 12: the retrospective: how one runs, when one is due, kinds of fault, suggestions and their figure, the tool, the skill, where it is shown, and how a human judges whether the retrospectives work |
| [docs/design/telegram-page.md](docs/design/telegram-page.md) | Design part 13: every question recorded with the Telegram switch on or off, what the pages show of a question, and the Telegram page |
| [docs/design/timeline.md](docs/design/timeline.md) | Design part 13: the timeline of the live sessions on the Activity page: the `timeline` address, when a run was at work, and the panel |
| [docs/design/session-names.md](docs/design/session-names.md) | Design part 15: a name for each session: how the agent gives it with its claim, how it is recorded, where it is shown, and the terminal tab's title |
| [docs/design/setup-guide.md](docs/design/setup-guide.md) | Design part 16: the setup guide: the `setup` address that serves it, what it tells the agent step by step, and what it does with what a repository already has |
| [docs/design/public-site.md](docs/design/public-site.md) | Design part 17: the public site and the public repository: the page and its sample, its pictures and figures, how it is published, the readme, the checks, the trial and the opening |
| [docs/design/worktrees.md](docs/design/worktrees.md) | Design part 18: worktrees: the script that lists, makes, brings up to date and removes one, where a clone is, the folder a session works in, the addresses, what is recorded, and the Worktrees page |
| [docs/design/speedometer.md](docs/design/speedometer.md) | Design part 19: the speedometer of the timeline: how a figure of the project's spending is counted, what `timeline` answers of it, and what the panel shows |
| [docs/design/human-and-context.md](docs/design/human-and-context.md) | Design part 20: when the human last spoke to a session, and how full its context is: the prompts' reports, the address for the status line, what is recorded, what `activity` and `timeline` answer, and what the Activity page shows |
| [docs/design/quality-order.md](docs/design/quality-order.md) | Design part 21: the Quality page in the order of a reader's questions: its head, the row of links to its sections, the three headings, the order of the rows, the long lists, the tables, and the Retrospectives page |
| [docs/design/help-pages.md](docs/design/help-pages.md) | Design part 22: the help pages: the link "Help", the addresses, where the text is kept, the page, what each of the seven pages holds, and how a help page is kept true |
| [docs/design/agent-messages.md](docs/design/agent-messages.md) | Design part 23: a message from an agent to the human: the tool `tell`, what is recorded, the addresses, where the pages show it, how it reaches Telegram, and what the `/lead` skill says of when to tell |
| [docs/design/all-projects-activity.md](docs/design/all-projects-activity.md) | Design part 24: the Activity page of all projects: the `activity` address of all projects, a colour for each project, the page's four panels, and its link in every page's row of links |
| [docs/design/telegram-question-buttons.md](docs/design/telegram-question-buttons.md) | Design part 25: a choice for each question on Telegram: buttons read from the question's text, a row for each numbered question, the taps, Send and Z, where a choice is kept, and what Telegram does |
| [docs/help/new-project.md](docs/help/new-project.md) | The help page "A new project on the portal", which the portal shows at `/help/new-project`: what a project gets, the least it needs, what the skills ask and what the portal refuses |
| [docs/design/addresses-review.md](docs/design/addresses-review.md) | A review of the API's addresses against the pages' addresses on 2026-12-09: what each page is made from, what no page shows, and five changes, ranked |
| [docs/setup/setup-guide.md](docs/setup/setup-guide.md) | The setup guide itself, for an agent in another repository, which the portal serves at `GET /setup` |
| [docs/design/telegram-formatting.md](docs/design/telegram-formatting.md) | How the Telegram messages look: what Telegram's formatting offers, and the look the human chose on samples |
| [docs/retrospective/whole-record-review.md](docs/retrospective/whole-record-review.md) | A review of this build's whole record on 2026-12-06, with nine changes to how the agents work, ranked |
| [docs/build/plan.md](docs/build/plan.md) | How the first version is built: decisions, what the machine has, dependencies, the slices and how each is checked |
| [docs/build/guidelines.md](docs/build/guidelines.md) | What the lead does: the start and the end of a session, talking to the human, how a work item is built, checked and reviewed, and several sessions at once |
| [docs/build/instructions-review.md](docs/build/instructions-review.md) | A review of the files an agent reads at its start, on 2026-12-08, with eight changes, ranked |
| [docs/running/running.md](docs/running/running.md) | How to start, stop, restart and update the portal, read its logs, run a second one, where the record is, Telegram's connection, and telemetry |
| [docs/build/progress.md](docs/build/progress.md) | Where the build's work items and handoffs are now, and where git keeps the ones from before |
