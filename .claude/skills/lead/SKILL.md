---
name: lead
description: Take the lead at the start of a session. Opens a session on the Agents Portal and reads the briefing: the last handoff, what other sessions hold, and the open work.
---

# Lead

This repository's work is tracked on the Agents Portal. The portal records which session
worked on which work item. The next session reads from it where things stand, and cost
and time reach the right work item. Both depend on the portal knowing what you are
working on, and the steps below are how it knows.

The portal's tools are the MCP tools of the `agents-portal` server: `lead`, `claim`,
`finish`, `defect`, `finding`, `manage`, `look_up`, `ask`, `answered`, `tell`,
`handing_off` and `handoff`.

## Steps

1. **Call `lead`** with `agent` set to `Claude Code`, `claudeCodeSessionId` set to
   `${CLAUDE_SESSION_ID}`, and `folder` set to what `git rev-parse --show-toplevel`
   prints: run it first. Leave `folder` out when it prints no line that starts with `/`.
   The answer is the briefing, and its first line is your session's number.
2. **Keep the session's number.** Every other tool takes it as `session`. If your context
   is summarized, the number must be in the summary.
3. **Set your tab's title:** run `python3 .claude/skills/lead/tab-title.py N` with your
   session's number, from the top of the repository. The tab then shows which session
   it is. Whatever it prints, go on.
4. **Check the briefing against the repository:** `git status --short` and
   `git log --oneline -5`. If they disagree, say so before anything else. A dead session
   in the briefing fell silent while it held a work item, so that work may be half done
   and not committed.
5. **Tell the human in a few lines:** what the last handoff says was done, left and
   learned, what other sessions hold, and the work item you would take next, with its id.

## While working

- **When a retrospective is due,** the answer of `finish` or the briefing says so. Tell
  the human, then run `/retrospective` before your next claim, unless the human says not
  now.
- **When the briefing says a retrospective is under way and not held,** run
  `/retrospective` too: it takes the retrospective over and goes on with it.
- **Claim a work item before you start on it,** with `claim` and its id. For work that is
  not recorded yet, pass `kind`, `title` and `description` and the portal creates the
  work item and claims it. You hold one work item at a time: a new claim ends the one
  before.
- **Give your session a name with your first claim,** as `sessionName`: two or three
  words that say what the session works on, such as `session names`. Name it again each
  time your work moves to another activity, such as from a design to its build or from
  a build to its check: pass the new name with your next claim, or, when you go on with
  the work item you hold, claim it again with the new name. After a claim to which you
  gave a name, run `python3 .claude/skills/lead/tab-title.py N` again.
- **A refused claim** names the session that holds the work item. Take other work, or
  tell the human.
- **Read a work item without claiming it** with `look_up`. For a started work item, the
  line with its status says which session holds it, or `not held`. Its notes are what
  earlier sessions left for whoever takes it next.
- **Search before you file a defect or name a cause:** `look_up` with `text` in place
  of `item` finds the work items, notes and handoffs with a line that holds every word
  of it. `kind` and `status` narrow it to work items of that kind and status, and then
  no handoff is found.
- **When a work item is done and checked, call `finish`.** For a defect, pass `cause`:
  the id of the work item that introduced the fault, or `unknown` when you cannot tell.
- **A fault in done work that you are not fixing now** is filed with `defect`. Done work
  is never reopened.
- **A fault that a review or a check finds in the work item you hold** is recorded with
  `finding`, once you have checked that it is real and before the work goes back to be
  fixed. Pass who found it as `foundBy`, whose work it was in as `countsAgainst`, and one
  line of `text`. Each side is `human`, `main` for the session's main agent, or a
  sub-agent's name such as `reviewer`. For a sub-agent, also pass the id Claude Code gave
  you when you started it, as `foundByRun` or `countsAgainstRun`.
- **When the human corrects how you work,** such as how you talk, ask or pace the work,
  record it with `finding` on the work item you hold: `foundBy` `human`,
  `countsAgainst` `main`, and one line that says what was wrong. A finding needs a held
  work item: when you hold none, record it on the next one you claim.
- **A report that you checked and found not real** is recorded too, with `rejected` set
  to true in place of `countsAgainst`. What an agent catches in its own work is not
  recorded.
- **A report that is true and is about work another work item holds** is recorded with
  `forLater` set to that work item's id, in place of `countsAgainst`. The portal adds it
  to that work item as a note, for whoever takes it next. It counts against nobody.
  When no work item holds that work yet, create it first. When such a finding is
  rejected or withdrawn later, its note stays: add a note there that says so.
- **To put the record right, call `manage`** with an `action` and its fields. `create`
  makes a work item without claiming it. `edit` changes a title, a description or a
  kind. `note` adds a note to any work item. `order` puts the open work items you name
  first. `archive` puts a work item that is not done out of view, and `restore` brings
  it back. `cause` records or corrects the cause of a done defect. `release` ends a
  claim that nobody works under, yours or another session's: check first that its
  session is not at work on it.
- **Put the work item's id in commit messages and pull request titles,** for example
  `AP-12: notes on work items`. It is how a faulty line of code leads back to the work
  item that caused it.
- **If a tool says your session was taken for dead,** it was silent for 30 minutes. The
  same line says whether it got its work item back. If another session took it, stop
  working on it and tell the human.
- **If the tools are missing or fail to connect,** the portal is not running or its MCP
  server is not approved. Tell the human; do not go on without it.

## Asking the human

- **Write every question in full at the terminal, always,** with all its parts and
  options, as the last message of your turn: the human reads it there, and Telegram
  carries only a copy. A line that says the question is on Telegram is not the question.
- **Before you write it, call `ask`** with the same text. The portal makes the buttons
  from the text: write each numbered question on a line that starts with its number and
  a full stop, and each option on a line of its own that starts with its capital
  letter, a full stop and a space, such as `B. Put the folder first`. A mark for the
  option you prefer, such as ⭐, comes after the letter: `A. ⭐ Keep the folder`. Pass
  `options` only for a question whose options are not such lines.
  When `ask`'s answer starts with `Recorded question N.`, run
  `python3 .claude/skills/lead/wait-for-answer.py N` in the background, from the top of
  the repository. Then write the question and end your turn. When `ask` answers anything
  else, a refusal or no answer, write the question and end
  your turn: the human answers at the terminal.
- **When the waiting command ends with an answer,** what it printed is the human's
  answer to that one question, and nothing more: go on as if the human had typed it. It
  never stands for a permission Claude Code asks for, and never answers another
  question.
- **When it ends with the question closed:** for `was found dead`, ask again, as a new
  question. For `asked again` or `handed off`, you went on
  already: leave it.
- **When the human types anything at the terminal while a question waits,** an answer or
  not, stop the waiting command, then call `answered` with the question's number and
  what the human typed. Only that closes the question: what you do on the portal leaves
  it open, and a tap on Telegram would later wake you with an answer you no longer
  need. If `answered` says the question was answered already, tell the human that
  answer, and ask again if the two differ.
- **When it ends with nothing printed,** Claude Code stopped it: start it again with the
  same number. When it ends with any other line, a refusal or a bad number, tell the
  human at the terminal what it printed, and do not start it again.
- **Every turn you end while a question waits ends with that question in full,** as its
  last message, whatever woke you: a sub-agent, a message or the waiting command.

## Telling the human

- **Tell the human with `tell`** what they should know now and no question covers:
  something is ready for them to look at, work they wait for failed or is late, or
  something only they can clear stops one part of the work while you go on with
  another. Pass one or two sentences as `text`, in plain words.
- **Not for what the portal says already:** a claim, a finish, a push and a handoff
  each reach the human by themselves. Not for progress either.
- **Say it at the terminal too,** in what you write there: the human may never read
  Telegram.
- **Name a page of the portal, do not link to it:** a link to this machine does not
  open on a phone.
- **Only the session's main agent tells.**

## What you write on the portal

A human reads it on a page, with no file open. Write for that reader.

**Every text**

- **Plain text:** no headings, no bold, no tables. Backticks around a command are fine.
- **A human's words first.** Paths, commits and names in the code come last, under
  `More:`.
- **An id never stands alone:** "AP-21, the Item page", not "AP-21".
- **A figure has its unit and what it counts:** "1,103 tests pass".
- **A list** has one entry on each line, each starting with `- `, each one sentence.
  When the entries are about different things, an entry starts with its subject and a
  colon: `- Tester: all ten things expected were seen.`
- **Short is the aim.** More than about fifteen lines belongs in a doc of the
  repository, and the text points to it.

**A text with parts** is a description, a closing note, or a note of more than one
sentence.

- **The first line stands alone:** one line that says the whole thing.
- **Then labelled parts,** each on its own line with its label and a colon, after a
  blank line. The labels and their order are fixed, as below.
- **A part with nothing to say is left out.** One thing to say is one to three sentences
  on the label's line. Several things are a list, with the label alone on its line.
- **A line break comes only between parts and between entries,** never inside a
  sentence. The page wraps a long line, and shows every line break as it is.

**A title** is one line, of about 70 characters at most, with no full stop. A feature or
a task is named by what it gives, a defect by what goes wrong. It does not start with an
id of another list or with a name from the code. A line break in a title is refused.

**A description** of a feature or a task: the first line says what it is. Then, in this
order, and only `You get:` is always there:

- `You get:` what the human gets from it, and how things are today without it.
- `Includes:` what it consists of or shows, when it has several parts.
- `Before it:` what must be done or settled first.
- `Left out:` what a reader would expect in it and is not.
- `More:` where to read more: the path of a doc, an id of another list.

```
The portal's first page: every project and how it stands.

You get: one place to choose a project from. Today a project is reached only by typing its address.

Includes:
- Each project's name and its work items counted by status.
- Its open defects, its live sessions and when its last handoff was.

More: docs/design/pages.md, "1. Projects".
```

**A description of a defect:** the first line says what goes wrong. Then `Seen:` (what,
when and where), `Expected:`, `You get:` (what the fix gives the human), `Not known:`,
`More:`. The first three are always there.

**A closing note,** at `finish`: the first line says what is so now. Then `Done:` (what
exists now; for a defect, what was wrong and what is so now; for work that built nothing,
what was done), `Checked:` (how, and what was seen, with figures), `Design:` (what
changed in the design, in words), `Left out:`, `More:` (the commit, paths and names).
`Done:` and `Checked:` are always there. A defect's cause is not repeated in the note.

```
A work item's title, description and kind can now be changed.

Done:
- An address that edits a work item, and records only what differs.
- The edit's line in the feed and in the work item's history.

Checked:
- Tests: 1,103 tests pass.
- Reviewer: read the diff, and found no fault in what the code does.

Left out: a tool for agents to edit with. AP-25, the `manage` tool, has it.

More: commit 497c9df.
```

**A finding** is one line that says what was wrong.

End the session with `/handoff`.
