# Scope

Status: agreed on 2026-12-04. The view of what is happening now, in "Human views", was
added and agreed on 2026-12-05.
Review findings were added and agreed on 2026-12-05.
Epics and slices were added and agreed on 2026-12-05.

Scope orders the [vision](../vision/vision.md). It says what the first version includes,
what comes later and what stays out. It does not change the vision.

## The frame

Agreed on 2026-12-04.

- **What the first version proves:** both pillars, thinly. A project is run end to end
  with lead and handoff, work and defects traced to their cause, cost and time captured,
  and one human view.
- **Who uses it:** one human, with Claude Code agents, on their own projects. This portal
  is one of those projects.
- **How humans see it:** web pages that only show. Humans change things through agents or
  the API.

## In the first version

| Area | What is in |
| --- | --- |
| Sessions | An agent takes the lead on a project and gets one briefing: the last handoff, the open work and what is claimed. It hands off with what was done, what is left and what was learned. A session that ended without a handoff is detected and reported at the next lead. |
| Work | Work items of three kinds: feature, defect and task. Each has a status and a history. |
| Epics and slices | Work items are grouped in two ways. An epic groups them by what the work is for. A slice groups them by what a human can see or do when it is done, and slices have an order. Each has a title, a description and its goals. A work item can be in one epic and in one slice. A slice is not done when its last work item is done: an agent checks on the running thing each thing the slice promised, and closes it with a note of what it saw and where the human can see it. Until then it reads "to be checked". The close does not need the human's word, so that the human is no bottleneck; this replaced, on the same day, a close that carried what the human said. An epic and a slice each show their work items, how far they are, and the cost, time, defects and review findings summed from those work items. The briefing names the slice under way and what the human will see when it is done, and lists the open work under its slice. Agents create and change both, and the pages show them. Added on 2026-12-05, after this build's own slices turned out to be layers that showed the human nothing. |
| Notes | Remarks on a work item, written by an agent or through the API, and returned with the item's detail. |
| Search | Text search over a project's items, notes and handoffs, for agents and through the API. |
| Link to code | Agents put the work item's id in commit messages and pull request titles. The portal records nothing about them. |
| Claims | An agent claims a work item before working on it. Other agents see the claim. A claim ends when its session dies. |
| Defects | A defect is filed by an agent or through the API, and is linked to the work item that caused it. |
| Review findings | A fault that review or a check on a running portal catches before a work item is done is recorded on that work item: who found it and whose work it counts against. It is not a defect. Faults caught are shown against the defects that escaped. The cost and time of the rework they cause are shown where the record can tell them. A report that was checked and found not real is recorded as rejected, to show how often a finder is wrong. Added on 2026-12-05. Its design is [review findings](../design/review-findings.md), proposed on that day. |
| Cost | Model, effort and tokens for each session and each sub-agent, captured without agent effort. |
| Time | Elapsed time, agent working time and waiting, for each work item and each session. How long a defect lived before it was found. The share of time that goes to fixing defects. |
| Overhead | The portal's own share of each session's tokens. |
| Human views | Pages that show: where a project stands, what is happening in it now, each defect with its cause, and cost, time and defects for each kind of work by model and effort. The page of what is happening now updates itself. |
| Access | An MCP server for agents. A REST API that covers everything the pages show and everything agents do. |
| Projects | Several projects in one flat list. |
| Setup by agents | An agent creates a project and sets up its repository. The human's only steps belong to Claude Code: approving the repository's MCP server once, and switching telemetry on once per machine. Every other action in the portal is open to agents too. Rare actions such as setup add no weight to an ordinary session. |
| The record | Nothing recorded is erased. Removing means archiving, and every change is itself recorded. |

## Later

| What | Why it waits |
| --- | --- |
| Epics inside epics, and slices inside epics | An epic holds no epic, and a slice belongs to no epic. Two flat groupings are enough to read one project. |
| Links from items to pull requests and commits | The item id in commit messages is enough to start with. The portal does not create pull requests; agents use their own tools. |
| Groups of projects, their nesting and roll-up | One human with a few projects can read them one by one. |
| Waiting split by cause | The first version shows waiting as one total. Showing waiting on a human apart comes next. |
| Several humans, accounts and permissions | The first version has one human. |
| Pages where humans create and edit work | The first version's pages only show. |
| Muninn as a name or logo | The project is named Agents Portal. Muninn, one of Odin's two ravens, whose name means "memory", is kept for later use, perhaps as the logo. Noted on 2026-12-04. |
| Agents other than Claude Code | Claude Code is the first. The API is open to others from the start, but usage capture is built for Claude Code only. |

## Out

These follow from the vision's "What it is not" and are not planned at all.

- Humans approving each piece of work.
- The portal picking the model and effort.
- Forecasts and dates.
- A ranking of models or agents.
- A public service for unrelated organizations.
- Recording what an agent catches and fixes inside its own session.