# Agents Portal

A web portal where AI agents and humans run software projects together. The vision doc
says what it is and who it is for.

## Working together

- **Questions:** show them numbered, with lettered options. Put a ⭐ at the start of the
  option you prefer, and end with an option Z that selects all your preferences.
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
and the skill templates under `templates/skills/`.
This file is the index and holds nothing that a doc already says.
When a doc is added, moved or removed, update the table in the same change.
When the user asks for the HTML of a doc, make it with `python3 tools/md-to-html.py <path>`,
for the doc and the docs it links to. Do not write a page by hand. The HTML sits beside the
`.md` file and is not committed.

| Doc | What it holds |
| --- | --- |
| [docs/vision/vision.md](docs/vision/vision.md) | What the portal is, who it is for, the problem, the two pillars and the principles (agreed; epics and slices added on 2026-12-05; reaching the human away from the terminal, then the retrospective, added on 2026-12-06; the portal shown to the world, a public site and a public repository, added on 2026-12-08) |
| [docs/scope/scope.md](docs/scope/scope.md) | What the first version includes, what comes later and what stays out (agreed; review findings, then epics and slices, then commits and pushes, added on 2026-12-05; Telegram, then the retrospective, added on 2026-12-06; the Telegram page, and questions recorded with the switch on or off, then the timeline of the live sessions, then session names, added on 2026-12-07) |
| [docs/design/records.md](docs/design/records.md) | Design part 1: the event log, the kinds of event, the things recorded, claims, how cost, time and defects reach a work item, and what the answers keep to stay fast (agreed) |
| [docs/design/session-exchange.md](docs/design/session-exchange.md) | Design part 2: lead and the briefing, claiming and finishing items, handoff, dead sessions (agreed) |
| [docs/design/capture.md](docs/design/capture.md) | Design part 3: the skills, the MCP server and Claude Code telemetry; how reports become cost and time; no hooks (agreed) |
| [docs/design/api-and-mcp.md](docs/design/api-and-mcp.md) | Design part 4: the MCP tools, the three skills, the REST addresses, notes, search, setting up a repository (agreed) |
| [docs/design/pages.md](docs/design/pages.md) | Design part 5: the six pages and what each shows, since AP-138 how a path in a text links to its file on GitHub, since AP-22 the Session page, and since AP-18 the Projects page, the portal's first page (agreed) |
| [docs/design/review-findings.md](docs/design/review-findings.md) | Design part 6: what a review finding is, how it is recorded, rework, and where it is shown (agreed) |
| [docs/design/texts.md](docs/design/texts.md) | Design part 7: the shape of every text an agent writes on the portal: title, description, note, closing note, finding, handoff, a kind of fault and a suggestion, and where the tools and the skills carry it |
| [docs/design/epics-and-slices.md](docs/design/epics-and-slices.md) | Design part 8: what an epic and a slice are, how a slice is checked and closed, how they are recorded, and where they are shown (agreed) |
| [docs/design/commits-and-pushes.md](docs/design/commits-and-pushes.md) | Design part 9: how the portal learns of commits and pushes from git, what it keeps of them, the states of a commit, and where they are shown (agreed) |
| [docs/design/telegram.md](docs/design/telegram.md) | Design part 10: how the portal reaches the human on Telegram: connecting, the switch on the Activity page, the messages for what happens, the line that says when Telegram was last not reached, and why a call failed (agreed on 2026-12-06; built) |
| [docs/design/telegram-questions.md](docs/design/telegram-questions.md) | Design part 11: questions and answers on Telegram: how an agent asks, how a tap or a reply answers, how the answer wakes the session that asked, what is recorded and shown, and the five work items (agreed on 2026-12-06; asking, waiting, the question on Telegram, which doings close it and the question always at the terminal built with AP-115, AP-116, AP-117, AP-133 and AP-146, and answering on Telegram with AP-118 on 2026-12-07; AP-164 and AP-165 changed asking with the switch off and what a turn of the switch does, as part 13 says; the pages not built yet; the menu is not designed yet) |
| [docs/design/retrospective.md](docs/design/retrospective.md) | Design part 12: the retrospective, a step in which an agent reads the record and changes how the agents work: how one runs, when one is due, kinds of fault, suggestions and their figure, the tool, the skill, and where it is shown (agreed on 2026-12-06; its start, takeover and reading built with AP-123, when one is due with AP-124, its kinds of fault and sorting with AP-125, its suggestions with AP-126, its skill `/retrospective` with AP-127, the work since the last one with AP-144, and its section of the Quality page and lines of the feed with AP-128 and AP-142; the first retrospective run as AP-145 on 2026-12-06, and the lines that say one is due turned on with AP-129; the Retrospective page built with AP-154) |
| [docs/design/telegram-page.md](docs/design/telegram-page.md) | Design part 13: every question is recorded with the Telegram switch on or off, what a turn of the switch does to a question that waits, what the Activity page and the Item page show of a question, the Telegram page for the whole portal, and the six work items (agreed on 2026-12-07; asking with the switch off built with AP-164, and a turn of the switch with AP-165; on 2026-12-08 the Activity page opens a question from the timeline and answers it with a click, in place of a section of questions; the pages not built yet) |
| [docs/design/timeline.md](docs/design/timeline.md) | Design part 13: the timeline of the live sessions, the first panel of the Activity page: the sample, the `timeline` address and what it answers, when a run was at work, the panel, what it cannot show, and the three work items (agreed on 2026-12-07; its look agreed on a sample with AP-163; the `timeline` address built with AP-174; the panel, with each run's model and effort, built with AP-175; a session that waits for an answer shown with AP-176) |
| [docs/design/session-names.md](docs/design/session-names.md) | Design part 15: a name for each session: what it is, how the agent gives it with its claim, how it is recorded, where it is shown, how the terminal's tab gets it as its title, and the four work items (agreed on 2026-12-07; the name given with a claim built with AP-179, the tab's title with AP-180, and the pages with AP-181, on a sample agreed on 2026-12-08; Telegram with AP-182) |
| [docs/design/setup-guide.md](docs/design/setup-guide.md) | Design part 16: the setup guide: the one line you say to an agent, the `setup` address that serves the guide, what the guide tells the agent step by step, what it does with what a repository already has, what the first trial saw, and the three work items (agreed on 2026-12-08; the address and the guide built with AP-28; since AP-197 the registration is written before the project is created; the check, AP-29, not made yet) |
| [docs/setup/setup-guide.md](docs/setup/setup-guide.md) | The setup guide itself, written for an agent in another repository: the eight steps that put that repository on the portal. The portal serves it at `GET /setup`, with its own address and folder filled in |
| [docs/design/telegram-formatting.md](docs/design/telegram-formatting.md) | Research for AP-192, on 2026-12-08: how the Telegram messages look today, why they read as raw, what Telegram's formatting offers, a proposal, and the look the human chose on real samples on 2026-12-08: grouped by session with a mark for each kind, and each option of a question in a grey block with a blank line above, and the session's name in bold (agreed; built with AP-193, AP-200 and AP-182) |
| [docs/retrospective/whole-record-review.md](docs/retrospective/whole-record-review.md) | A review of this build's whole record on 2026-12-06: where the money, the time, the faults and the defects go, a check of retrospective 1, and nine changes to how the agents work, ranked (for the human to choose from) |
| [docs/build/plan.md](docs/build/plan.md) | How the first version is built: decisions, what the machine has, dependencies, the four slices, the order of what is left, the four slices that build epics and slices, the slice that builds commits and pushes, and how each is checked (agreed) |
| [docs/build/guidelines.md](docs/build/guidelines.md) | What the lead does at the start and the end of a session, how it talks to the human, and to get a work item built, checked and reviewed, and each slice checked as a whole on a copy of the real record; which agent does which part: lead, developer, reviewer; how any number of sessions build at the same time, each in its own folder (agreed) |
| [docs/build/instructions-review.md](docs/build/instructions-review.md) | A review of the files an agent reads at its start, on 2026-12-08: how long they are, what Claude Code's docs advise, where they differ, and eight changes, ranked (for the human to choose from) |
| [docs/running/running.md](docs/running/running.md) | How to start, stop and restart the portal, keep it running as a service, bring it to the pushed code, read its logs, run a second one to try things out, the service's own folder and where the record is, how the portal is connected to Telegram, what switches telemetry on, and how to time its answers |
| [docs/build/progress.md](docs/build/progress.md) | Where the build's work items and handoffs are now, on the portal, and where git keeps the tracker and the handoffs from before |
