# Design: the texts

Status: asked for by the human on 2026-12-05, and written with AP-46. The approach was
agreed then: one shape for each kind of text, carried by the tools and the skills.

Part 7 of the design. It says how the texts that agents write on the portal are shaped: a
work item's title and description, a note, a closing note, a finding and the three
sections of a handoff. It builds on [the records](records.md),
[the session exchange](session-exchange.md) and [the pages](pages.md).

A question an agent gives the portal with `ask`, since AP-115, is not one of these texts
and has no shape here: it is the question as the agent writes it at the terminal, options
and all. [Questions on Telegram](telegram-questions.md) has its rules.

## Why

A human reads these texts on the pages, with no file open. Until 2026-12-05 most of them
were one block of up to 1,600 characters, written by an agent for the next agent: paths,
commits and names of classes came before what the human got. The pages keep a text's line
breaks, and nobody used them.

The portal does not check a text's shape, but for one rule: a title is one line. The rest
is guidance, and an agent follows it because the tools and the skills say it where the
agent writes.

## Rules for every text

A title and a finding are one line each, and only rules 1 to 3 reach them.

1. **The text is plain.** The pages show it as it was written, so it has no headings, no
   bold and no tables. Backticks around a command or an address are fine.
2. **An id never stands alone.** A work item is named with what it is in a few words,
   such as "AP-21, the Item page". So is an id of another list, such as "S4-01 in the
   build plan".
3. **A figure has its unit and what it counts,** such as "1,103 tests pass".
4. **A human's words come first.** What only an agent needs comes last: a path, a
   commit, the name of a class, a function or a test. In a text with parts it goes under
   `More:`. In a handoff it goes at the end of its entry.
5. **A list has one entry on each line,** each starting with `- `. An entry is one
   sentence. In a handoff it may be two.
6. **An entry starts with what it is about, then a colon,** when the entries of a list
   are about different things: `- Tester: all ten things expected were seen.` The eye
   finds an entry without reading it.
7. **Short is the aim.** A text that needs more than about fifteen lines holds what
   belongs in a doc of the repository: it goes there, and the text points to it.

## Rules for a text with parts

A description, a closing note and a note of more than one sentence have parts.

1. **The first line stands alone.** It is one line, a sentence or a phrase that ends with
   a full stop, and it says the whole thing in a human's words. A reader who stops there
   knows what the text is about.
2. **Then come labelled parts.** A part starts on its own line with its label and a
   colon, such as `You get:`. A blank line comes before each part.
3. **The labels and their order are fixed** for each kind of text, as given below. A part
   with nothing to say is left out, not written with "none".
4. **A part with one thing to say is one to three sentences,** on the line of its label.
   **A part with several things is a list:** its label alone on a line, then the entries.
5. **A line break is written only between parts and between entries,** never inside a
   sentence. The pages wrap a long line, and they show every line break as it is. The
   examples below have long lines for that reason.
6. **`More:` is a part like any other,** so it is sentences or a list too, and never a
   block. It holds what only an agent needs: paths, commits, names in the code, ids of
   other lists.

## A title

One line that says what the work item is, in a human's words.

- **A feature or a task** is named by what it gives: "Text search over work items, notes
  and handoffs".
- **A defect** is named by what goes wrong: "Restarting the portal's service says it
  answers before it does".
- **It is at most about 70 characters,** has no full stop, and does not start with an id
  of another list.
- **A title with a line break is refused,** with 400, wherever a title is taken: when a
  work item is created, with or without a claim, when a defect is filed and when a work
  item is edited. A title is written back on one line, in the briefing and in the lists.

## A description

**Of a feature or a task.** The first line says what the work item is. Then, in this
order:

| Label | What it holds | Is it always there |
| --- | --- | --- |
| `You get:` | What the human gets from it, and how things are today without it. | Yes |
| `Includes:` | What it consists of or shows. | When it has several parts |
| `Before it:` | What must be done or settled first. | When there is something |
| `Left out:` | What a reader would expect in it and is not. | When there is something |
| `More:` | Where to read more: the path of a doc, the id in another list. | When there is something |

```
The portal's first page: every project and how it stands.

You get: one place to choose a project from. Today a project is reached only by typing its address.

Includes:
- Each project's name and its work items counted by status.
- Its open defects, its live sessions and when its last handoff was.
- Archived projects, listed apart.

More: docs/design/pages.md, "1. Projects". S3-01 in the build plan.
```

**Of a defect.** The first line says what goes wrong. Then, in this order:

| Label | What it holds | Is it always there |
| --- | --- | --- |
| `Seen:` | What was seen, when and where. | Yes |
| `Expected:` | What should have happened. | Yes |
| `You get:` | What the human gets from the fix. | Yes |
| `Not known:` | What is not yet known about it. | When there is something |
| `More:` | Where to look: a command, a file, a log. | When there is something |

```
After a restart of the portal's service, it is said to answer a moment before it does.

Seen: on 2026-12-05 the restart printed "OK: the portal answers", and a request made right after it found no portal. Two seconds later the pages answered.

Expected: the restart says OK only once the new process answers.

You get: after a restart says OK, the portal is there, for a human and for an agent that goes on at once.

Not known: whether the check reached the old process before it stopped.

More: tools/portal-service.sh, the restart and its check.
```

## A closing note

Written at a finish. The first line says what is so now: what exists, what is put right,
or what was found out. Then, in this order:

| Label | What it holds | Is it always there |
| --- | --- | --- |
| `Done:` | What exists now and did not before. For a defect, what was wrong and what is so now. For work that built nothing, such as a check or a rewrite, what was done. | Yes |
| `Checked:` | How it was checked and what was seen, with figures. For a defect, how it was seen that the fault is gone. | Yes |
| `Design:` | What changed in the design, in words. The doc's path goes under `More:`. | When it changed |
| `Left out:` | What was not done, and which work item has it, if one has. | When there is something |
| `More:` | The commit, and the paths and names that only an agent needs. | When there is something |

A defect's cause is not named in the note: it is given at the finish, and the portal
shows it.

```
A work item's title, description and kind can now be changed.

Done:
- An address that edits a work item, and records only what differs.
- The edit's line in the feed and in the work item's history.

Checked:
- Tests: 1,103 tests pass.
- Reviewer: read the diff, and found no fault in what the code does.
- Tester: all ten things expected were seen on a second portal.

Design: the rules of an edit were added.

Left out: a tool for agents to edit with. AP-25, the `manage` tool, has it.

More: commit 497c9df. docs/design/api-and-mcp.md, "Editing a work item".
```

A repository may ask for more under these labels. This build does, in its
[build guidelines](../build/guidelines.md).

## A note

A note says where a work item stands, for whoever takes it next. A note of one sentence
is only that sentence. A longer one has a first line that says where the work item
stands, then, in this order:

| Label | What it holds | Is it always there |
| --- | --- | --- |
| `Done so far:` | What is finished. | When something is |
| `Next:` | The next step, or the next steps. | Yes |
| `Watch out:` | What is easy to get wrong. | When there is something |
| `More:` | Paths, commits and names. | When there is something |

The `text` of each entry of `itemsLeft` in a handoff is such a note.

## A finding

One line that says what was wrong. [Review findings](review-findings.md) has its rules,
and this doc adds none. Since AP-56 a finding for later is one line that says what the
later work must mind, and the portal writes the note that carries it: one line, "A
remark for later, found by reviewer on AP-50, Slices in the record:", then the finding's
text.

## A kind of fault

Added on 2026-12-06, with AP-125. A retrospective writes a kind's two texts, each one
line:

- **Its name** names what went wrong, not where, in a few words with no full stop, such as
  "a rule with a gap". Not "the tests of AP-40".
- **What belongs under it** says which faults go there, in one sentence, such as "a rule
  that leaves a case unsaid, found when the code meets it".

[The retrospective](retrospective.md) has the limits of each.

## A suggestion

Added on 2026-12-06, with AP-126. A retrospective writes a suggestion's text, and later
why it helped or was withdrawn, each one line:

- **Its text** says what to change in how the agents work, in one sentence, such as "the
  brief says what a missing field gets". It names the change, not the fault.
- **Why** says what the figure or the findings showed, in one sentence.

## A handoff

Each of the three sections is a list from its first line. A section has no first line of
its own and no labels: the section's name is its label. So the rules for a text with
parts do not reach it, and the rules for every text do.

| Section | Its entries |
| --- | --- |
| `done` | One for each work item finished: its id, what it is in a few words, a colon, and what is so now. Then one for anything done outside a work item. |
| `left` | The first is `- Next:` with the work item to take next, its id and what it is. Then one for each work item left unfinished: its id, what it is, and where it stands in a few words. Then one for anything else that is open: a failing test, changes not committed, commits not pushed. |
| `learned` | One for each thing the next session needs and could not find quickly. What should last goes into a doc of the repository, and the entry ends with where. |

- **A section with nothing to say is `- Nothing.`** It is not sent empty.
- **Every entry starts with what it is about, then a colon,** as the examples below do.
- **The detail of an unfinished work item is in its note,** the `text` of its entry in
  `itemsLeft`. Its entry in `left` only says where it stands.
- **`left` does not list the open work.** The portal has it, and the next briefing shows
  it. Only the work item to take next is named.
- **The work item under `- Next:` is named once.** When it is also unfinished, where it
  stands is said in that entry, and it gets no second one.
- **An entry is at most about 120 characters,** so that eight of them fit in a section.
  The limit of 1,000 characters for a section stays.

```
- AP-41, descriptions that stand alone: each of the 18 open work items says what it is.
- AP-46, texts in one shape: every new text has a first line and labelled parts.
- Filed: AP-47, the briefing prints an empty handoff section as nothing.
```

```
- Next: AP-40, the Activity page as a live dashboard. Its design comes first.
- Not pushed: 8 commits on main. Push when the human asks.
```

## Where the guidance is carried

An agent in another repository has none of this repository's docs. So the shapes are
written where it reads them when it writes:

- **The two skills,** `/lead` and `/handoff`, hold the rules and the shapes in full: the
  title, the description, the closing note and the finding in `/lead`, and the three
  sections and the note in `/handoff`, since a note is written at a handoff. They are in
  `templates/skills/`, and this repository's own copies are the same. Since AP-127 the
  third, `/retrospective`, holds the shapes of a kind of fault and of a suggestion, and
  points to `/lead` for the rest.
- **The MCP server's instructions hold the rules for every text,** in a few lines. An
  agent gets them once, when it connects, whatever skills its repository has.
- **The tools' descriptions hold the shape in a line.** Each field that takes a text says
  its first line and its labels, and no more, since every session carries them.

| Tool | Field | What its description says |
| --- | --- | --- |
| `claim` | `title` | For a new work item: what it is, or for a defect what goes wrong, in a human's words, on one line. |
| `defect` | `title` | What goes wrong, in a human's words, on one line. |
| `claim` | `description` | For a new work item: one line that says what it is, then the parts `You get:`, `Includes:`, `Before it:`, `Left out:`, `More:`; for a defect `Seen:`, `Expected:`, `You get:`, `Not known:`, `More:`. |
| `defect` | `description` | One line that says what goes wrong, then the parts `Seen:`, `Expected:`, `You get:`, `Not known:`, `More:`. |
| `finish` | `closingNote` | One line that says what is so now, then the parts `Done:`, `Checked:`, `Design:`, `Left out:`, `More:`. |
| `handoff` | `done`, `left`, `learned` | A list, one entry on each line, each starting with `- `; `- Nothing.` when there is nothing. |
| `handoff` | `itemsLeft` | A note on each unfinished work item: where it stands, then `Done so far:`, `Next:`, `Watch out:`, `More:`. |
| `manage` | `title` | For create and edit: what it is, or for a defect what goes wrong, in a human's words, on one line. Added with AP-25, as the next two. |
| `manage` | `description` | For create and edit: one line that says what it is, then the parts `You get:`, `Includes:`, `Before it:`, `Left out:`, `More:`; for a defect `Seen:`, `Expected:`, `You get:`, `Not known:`, `More:`. |
| `manage` | `text` | For note: where the work item stands in one sentence, or a first line and then the parts `Done so far:`, `Next:`, `Watch out:`, `More:`. |
| `retrospective` | `text` | For suggest: what to change in how the agents work, in one sentence on one line. Added with AP-126. |
| `retrospective` | `why` | For state helped or withdrawn: why, in one line. Added with AP-126. |
| `retrospective` | `name` | For kind: what went wrong, not where, in a few words on one line, with no full stop. Added with AP-125. |
| `retrospective` | `belongs` | For kind: which faults belong under it, in one sentence on one line. Added with AP-125. |

The server's instructions are these lines, word for word:

```
A human reads what you write here on a page: titles, descriptions, notes and handoffs.
- Write for the human first. Paths, commits and names in the code come last, under "More:".
- A description, a closing note and a longer note start with one line that says the whole thing. Then come labelled parts, each on its own line with its label and a colon, after a blank line. The field's description names the labels.
- Leave out a part with nothing to say. A part with several things is a list.
- A list has one entry on each line, each starting with "- " and one sentence long.
- Name a work item with what it is, such as "AP-21, the Item page". An id alone tells a human nothing.
- Plain text only: no headings, no bold, no tables.
The /lead and /handoff skills have the shapes in full.
```

**A repository set up before 2026-12-05** has the skills as they were. It gets the new
ones when they are copied again from `templates/skills/`. Until then its agents have the
server's instructions and the tools' descriptions. On 2026-12-05 this repository is the
only one set up.

## What agents read back

`look_up`, `claim` and the briefing write these texts back as plain text, among other
lines. Agreed with AP-46, and it changes "What each tool answers" in
[the API and MCP surface](api-and-mcp.md):

- **A text of one line** follows its label on the same line, as before:
  `Description: The title says it all.`
- **A text of several lines** starts on the line after its label, and each of its lines
  is indented by two spaces more than the line of its label.
- **A blank line inside a text stays empty,** with no spaces in it. Line breaks at the
  end of a text are not written back.
- **This holds for** a description and each note. A title and a finding are one line.
- **A section of the last handoff always starts on the line after its label,** in the
  briefing, with its lines indented by two spaces, whether it has one line or several:
  it is a list, and a list reads badly behind a label. An empty section is the one
  exception: it stays on its label's line and reads "none", as "Left: none". Empty is a
  text with no character, or with nothing but white space: spaces, tabs, line breaks and
  the like. Until AP-47, on 2026-12-06, it read "Left: " with nothing after it, and only
  a text with no character counted as empty.

So an agent sees where one text ends: the next line that is not indented, and not empty,
is the answer's own.

```
AP-7 feature, started: The Item page
Description:
  A page for one work item.

  You get: everything about a work item in one place.
Notes:
- session 7:
  The address is built and the page is not.

  Next: the page's History section.
- session 8: Done.
```

Since AP-179, the text that `claim` answers has one more line at its end, on the
session's name: [session names](session-names.md), "The tools".

```
Last handoff: session 8, at 2026-12-05T22:10:00Z
Done:
  - AP-41, descriptions that stand alone: each open work item says what it is.
  - AP-46, texts in one shape: every new text has a first line and labelled parts.
Left:
  - Next: AP-40, the Activity page as a live dashboard.
Learned:
  - Nothing.
```

## What comes later

- **The pages show a little Markdown and link ids inside a text.** Until then a list is
  read as its plain lines. It is its own work item, and its design is settled with the
  Activity page's.
- **Texts written before 2026-12-05 keep their shape,** but for the open work items,
  which were rewritten with AP-46. Done work items keep the words they had.
