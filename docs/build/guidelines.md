# Build guidelines

Status: agreed on 2026-12-04. Who reviews and who checks was changed on 2026-12-05, and
the check of the lead's own rules and the shape of a closing note were added. How a work
item is written was added on 2026-12-05, with AP-41, and the shape of every text with
AP-46.

What the lead does to get a work item built, checked and reviewed. It follows the
[build plan](plan.md). The work items are on the portal, in the project `AP`:
[progress](progress.md) says where to look.

This doc is for the lead only. The rules for writing code are not here: they are in the
developer's definition, which Claude Code loads for every developer.

## Agreed choices

| Question | Choice |
| --- | --- |
| When tests are written | First for the rules of the record. With the code for the REST and MCP layers. |
| Formatting and lint | Biome, as a development-only dependency. |
| Commits | One local commit for each work item, once its checks pass. |
| Who writes the code | A developer sub-agent, from a brief written by the lead. On Sonnet by default; the lead may choose Opus, by the rule below. |
| Review and searches | A fresh reviewer sub-agent on Opus reviews each work item before it is committed, and each slice at its end. Broad searches go to Claude Code's own Explore agent, on Haiku. |
| The check on a running portal | A tester sub-agent on Sonnet tries the work item on a second portal with real sessions. |

"The record" is the event log and the state worked out from it, in `src/record/`. Its
rules are the ones the design states, such as one claim at a time, and a session being
dead after 30 minutes of silence.

## Who does what

| Role | Agent | Defined in | What it does |
| --- | --- | --- | --- |
| Lead | The main session, on Fable | This doc and the `/lead` skill | Talks to the human. Writes each work item's brief. Writes the failing tests for the record's rules. Runs `npm test`, checks the findings, commits and finishes the work item on the portal. |
| Developer | A sub-agent on Sonnet or Opus | `.claude/agents/developer.md` | Writes the code for one work item until the checks pass. |
| Reviewer | A fresh sub-agent on Opus | `.claude/agents/reviewer.md` | Reviews each work item before it is committed, and a whole slice before the human sees it. Changes nothing. |
| Tester | A sub-agent on Sonnet | `.claude/agents/tester.md` | Tries a work item on a second portal with real Claude Code sessions, and reports what it saw. Changes nothing. |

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

## At the start of a session

`/lead` opens the session on the portal and gives the briefing. It is the same skill in
every repository, so this build's own steps are here. Added on 2026-12-05, when the
portal's skills replaced the ones that worked on files.

1. **Run the tests** after the briefing: `npm test`, with nvm loaded. The machine table in
   the [build plan](plan.md) says why.
2. **Compare.** Failing tests that the last handoff calls passing, or changes that were
   not committed, mean the session before ended badly. Say so before anything else.
3. **Wait for the human's go-ahead** before changing anything.
4. **Read a design doc only when the work item at hand needs it.** `CLAUDE.md` is the
   index.

## At the end of a session

Before `/handoff`, which records the handoff on the portal and ends the session:

1. **Run the tests** and report the result as it is. Failing tests go into "left".
2. **Update the docs table** in `CLAUDE.md` if a doc was added, moved or removed.
3. **Commit locally** what is finished and not yet committed, under its work item's id.
   What stays uncommitted goes into "left". Push what is committed, as "Commits" below
   says.
4. **Restart the portal** when `src/` changed and the portal runs as a service:
   `bash tools/portal-service.sh restart`. It does not pick up new code by itself. When it
   runs in the human's terminal, say in "left" that it still runs the older code.
   [Running the portal](../running/running.md) has the commands. Added on 2026-12-05.

## Talking to the human

Added on 2026-12-05, with AP-69. In session 10 the human could not tell where the work
stood, and said so four times: "speak clearly", "why can't you speak plainly", "can't you
just give me what I need now". These rules are the lead's reading of that.

- **The answer comes first, in one plain sentence:** "No. It is not done." Then what is
  so, in a few lines.
- **The lead decides what it can decide.** A question goes to the human only for what is
  the human's: what to build, in which order, and what a page should show. A step that
  every option contains is done, not asked about.
- **A small fault is settled by the lead and told in one line,** once, when it is fixed.
  It gets no question, and no place in three replies.
- **What the human asked for and can see comes first.** A page's look asked for today is
  built before a part of the record planned yesterday.
- **Work that leaves the order of the slices is said to do so,** before it starts, with
  what it pushes back.
- **Where the work stands is said in the words of the Project page:** the slice, its
  work items, and which of them are done.
- **When the human asks for a thing now,** the lead gives what works now, says what it
  is not, and files the lasting form as a work item.

## How one work item is built

1. **The lead claims the work item** on the portal, then reads the design doc it needs.
2. **For a work item in `src/record/`, the lead writes the failing tests first.** They
   follow the "Tests" rules in the developer's definition.
3. **A fresh reviewer checks the rules the lead settled alone,** after the lead has gone
   through "The lead's own check" below. The reviewer checks them before the tests are
   final and before any code. The lead writes them into the design doc and gives the
   reviewer that block, the design docs and the code that reads the same events. It asks
   for contradictions, for rules two developers would build differently, and for missing
   tests. Added on 2026-12-05: on AP-7 a rule of the lead's own was found wrong only
   after the code was built, and on AP-8 and AP-39 this check found the gaps first.
4. **The lead writes the brief** and starts one developer.
5. **The developer writes the code** until `npm test` passes, then reports.
6. **The lead runs `npm test` itself.** The developer's report is not proof. It reads
   the output cut down to the counts and the failures.
7. **A fresh reviewer reads the whole diff,** not the lead. The lead gives it the work
   item, the design docs and no opinion of the code, and checks each finding before
   acting on it.
8. **A tester tries the work item on a second portal,** when its "done" can be seen on a
   running portal. The lead says what should be seen.
9. **What is wrong goes back to the same developer,** with the reason. The lead fixes
   only what takes a few lines.
10. **The lead commits, pushes, then calls `finish`** on the work item, only when it is
    done and checked.

**Findings are recorded when they are found,** at steps 3, 7 and 8 alike, and when the
human reports one. The lead checks each report, then records it with `finding` before
anything goes back to be fixed: a fault with who found it and whose work it counts
against, and a report that does not hold as rejected. The time of the record is where
rework is counted from. Added on 2026-12-05, with AP-36.
[Review findings](../design/review-findings.md) has the rules.

Steps 6 to 8 were changed on 2026-12-05. Until then the lead read every diff and made
every check on a second portal itself, and one session's context was full after six work
items. The lead's context is for the briefs, the decisions and the human.

**What the lead keeps out of its own context:** whole diffs, whole answers of the API,
and whole batches of reports. It asks an agent or a command for the figures that matter.

**The closing note of a work item** has the shape of [the texts](../design/texts.md),
"A closing note". This build asks for more under two of its labels:

- **`Checked:`** has these entries, in this order, each one sentence that starts with
  its subject:
  - `- Design check:` when there was one before the code, with how many gaps were real;
  - `- Developer:` its model, and how many times the work went back to it;
  - `- Tests:` the count of `npm test`;
  - `- Reviewer:` how many faults it found that were real;
  - `- Tester:` what was seen, with the two or three figures that matter.
- **`More:`** has the commit.

An entry stays one sentence. The tester's other figures are not kept in the note.

The faults themselves are not listed in the note: since AP-36 they are findings on the
work item. The shape was changed on 2026-12-05, with AP-46: until then the note was one
paragraph.

## The lead's own check

Added on 2026-12-05, with AP-54, at the human's word: the findings are recorded so that
they steer the work. On that day the record had 126 faults against the lead on eight
work items and 19 against the developer. Nearly all of the lead's were caught before any
code, and their count did not fall from one work item to the next: each session's lead
made the same kinds again. These two lists are those kinds. The lead goes through one
before it hands its rules or its texts to a reviewer.

**Rules, before step 3 above.** For each address or tool:

- **What it takes:** each field, whether it is needed, and what a missing one or one of
  the wrong type gets.
- **What it answers,** key by key, and its status as a number.
- **Each refusal:** its status, whether it comes before or after the sign of life, which
  comes first when two apply, and its line word for word when a test pins it.
- **What "the same" and "differs" mean:** the exact text, with nothing trimmed.
- **What it records when nothing changes.**
- **Who may do it:** a work item of any status, a done one, one that another session
  holds, and a session that is unknown or has ended.

For each rule of the record, in the lead's tests:

- **A test that fails without the rule.** A test that cannot fail is not one.
- **The mirror case:** when the title alone is tested, the description alone is too.
- **After each refusal, nothing changed:** the state, and the events.
- **Two things at one moment,** a tie, the first and the last.
- **The same number in another project.**
- **The test file passes Biome and the type check** before it is handed over:
  `npx biome check --write <file>`.

For the docs:

- **Every doc that states the changed thing changes with it:** the records, the API, the
  pages, the texts, the skills and their examples.

**Texts, before a reviewer reads them with no file open:**

- **Every word is one the pages show,** or is explained where it stands. No word of the
  code, such as "detail", "totals" or "address", and no word of the agents' side, such
  as "briefing" or "takes the lead".
- **One thing has one name** through a text. Not "findings", "faults" and "what was found
  wrong" for the same thing.
- **Nothing is named by its place.** Not "the next work item" or "these four": its id and
  what it is.
- **No number of another list.** "Slice 2" of the build plan is another slice on the
  portal.
- **Each id is followed by what it is,** one phrase for each id.
- **A list entry is one sentence.**
- **`You get:` says what the human gets and how things are today.** For a work item that
  shows the human nothing by itself, it says so.
- **Nothing is promised that a later work item delivers,** and nothing contradicts the
  work items beside it.
- **`More:` holds only what an agent needs.**
- **Each thing a slice promises is one a human can see on the running portal.** Not a
  step of the work, and not what only an agent gets, such as the briefing or a search.
- **Each thing promised can be checked as written:** it says which, where and how many.
  Not "correctly", "as such", "each thing" or "three short lists".
- **The title fits what the text holds now,** after work items moved in or out of it.

The last three, the one on names and the one on numbers were added on 2026-12-05, from
the 15 faults that came back on AP-53, this build grouped into slices.

**Whether it works is read from the record.** At the end of a session the lead counts,
for each work item it finished, the faults that count against `main`, and says in the
handoff's "learned" when the count does not fall. A kind of fault that comes back is
added to these lists.

**A reviewer's remark that is true and belongs to later work is not a rejected finding.**
Rejected means the reviewer was wrong. Until the portal has an outcome of its own for
such a remark, AP-56, it is written as a note on the work item it concerns, and is not
recorded as a finding.

## How a work item is written

Added on 2026-12-05, with AP-41 and AP-46. The human reads the work items on the portal,
without the repository open. Until then most of them said only where to look, such as
"Slice 2 of docs/build/plan.md: to build", and their notes were one long block.

[The texts](../design/texts.md) has the shape of every text an agent writes on the
portal: the title, the description, the note, the closing note, the finding and the
handoff. The `/lead` and `/handoff` skills carry the same shapes. What holds for this
build beyond them:

- **The shapes hold however the work item is made:** with `claim`, with `defect`, or
  through REST.
- **A work item that falls short is rewritten,** not left: `POST .../items/{item}/edit`
  changes its title, description or kind. Done work items keep the words they had.
- **The id a work item has in the build plan,** such as `S4-01`, goes under `More:`.

## The brief

A developer knows its own rules already. The brief adds only what changes from one work
item to the next:

- the work item's id and what "done" means for it;
- the design docs to read, by path;
- the files it may change;
- the tests the lead wrote for it, if any.

## Commits

- One local commit for each work item, once `npm test` passes.
- The message starts with the work item's id, for example `AP-12: notes on work items`.
  The work items of slice 1 had ids of the tracker, such as `S1-03`.
- The message ends with a line naming the developer's model, for example
  `Developer: sonnet`.
- Only the lead commits.
- **The lead pushes after each work item's commit,** to `origin`, on `main`. Changed on
  2026-12-05, with AP-57, at the human's word: until then nothing was pushed unless the
  human asked, and 13 commits had piled up on the machine. Only committed work is pushed,
  and a work item is committed only once its checks pass.

## Review

Each work item is reviewed before it is committed, as step 7 above says. Then, at the end
of each slice, before the human sees it:

1. The lead starts a fresh reviewer with the slice's commits and the design docs. It does
   not pass its own opinion of the code.
2. The lead checks each finding before acting on it.
3. A fault in a done work item is a defect. It is filed on the portal with `defect`,
   or claimed as a new work item of kind defect when it is fixed at once. Its cause, the
   work item that introduced the fault, is named at its finish. It is fixed before the
   slice is shown.
