# Session names

Design part 15. Agreed on 2026-12-07, with AP-177. The name given with a claim is built,
with AP-179; the tab's title, the pages and the messages on Telegram are not. The
[scope](../scope/scope.md), row "Session names", says what a name is for, and this doc
says how it works.

The exact rules of each work item are written into this doc when the work item is
built, as in parts 10 and 11.

## What a name is

- **Two or three words that say what the session works on,** such as "session names".
  The agent chooses them.
- **One line of 1 to 30 characters,** with no space at either end and no quotation
  mark `"`, since a name is written between two of them. The portal refuses any other:
  "What fits a name" below.
- **Two sessions may have the same name.** The number tells them apart, and it is always
  written with the name.

## How the agent gives it

- **`claim` takes `sessionName`,** which may be left out. With it, the session is named
  in the same step as the claim. There is no tool of its own for it, so an ordinary
  session carries no more tools than today.
- **A name the portal refuses refuses the claim too.** Both happen, or neither, as with
  a work item created and claimed in one step.
- **The `/lead` skill tells the agent** to pass a name with its first claim, and again
  only when its work has changed so much that the name no longer says it.
- **A claim without a name, by a session that has none,** is made. Its answer ends with
  one line that says the session has no name yet and how to give one.
- **Through REST** a name is given with the claim's address, as `sessionName` in its
  body.

## In the record

- **A new kind of event, `session-named`,** made by the session, with the `name`. It is
  added with the claim's own events, right before `item-claimed`.
- **A name equal to the one the session has adds no event.**
- **A session's name is the one of its newest `session-named`.** The record keeps each.
- **An answer that names a session by its number gives the name beside it,** and leaves
  it out for a session with none. Each work item below adds it to the answers it needs.

## A session is given a name when it claims work (AP-179)

**What fits a name**

A character is a UTF-16 code unit, as JavaScript counts a string's length, as for a
question. The checks come in this order, and the first that applies is the one named:

| What is wrong | Example |
| --- | --- |
| It is empty | `""` |
| It is longer than 30 characters | a name of 31 |
| It has a line break, `\r` or `\n` | `"session\nnames"` |
| It has another character that cannot be shown: U+0000 to U+001F, U+007F to U+009F, U+2028 or U+2029 | a tab, or the escape character, which would end a terminal's title early |
| It starts or ends with white space | `" names"`, and `"   "` |
| It has a quotation mark `"` | `the "tab" title` |

- **A name that does not fit is refused** with `SessionNameDoesNotFitError`, a new error
  of the record, in one line that says what is wrong:
  `The session's name does not fit: it is 31 characters long and the limit is 30. Fix it and claim again.`
  The words for what is wrong are those of `src/record/text-problems.ts`, with two new
  ones: `it has a character that cannot be shown` and `it has a quotation mark`. REST
  answers it with 400.
- **In the record the name is checked before anything else of the claim,** so
  `Claims.begin` with a name that does not fit, on a work item that does not exist, is
  refused for the name.
- **Through REST, what was refused before the record is asked still is, in the order it
  was:** a body that does not fit, a session that does not exist or has ended, and at
  the claim's address a work item that does not exist, with 404. Only then is the name
  judged.
- **Nothing is cut or changed:** a name is kept as it was given.

**In the record**

- **`Claims.begin` and `Claims.beginOnNewItem` take `sessionName`,** which may be left
  out. `draftBeginOnNewItem` takes it too.
- **The events are added together, all or none:** `session-named`, then `item-claimed`.
  On a new work item `session-named` is still right before `item-claimed`:
  `item-created`, then the placing in a slice or an epic if the work item has one, then
  `session-named`, then `item-claimed`.
- **`session-named` is done by the session** and has `name` in its details.
- **A name equal to the one the session has adds no `session-named`.** Equal is the
  same string, capitals included. The claim is made as without a name.
- **A session that claims the work item it holds** adds no `item-claimed`, as before.
  With a name other than the one it has, it adds `session-named` alone. So a session
  that forgot the name gives it by claiming again the work item it holds.
- **A claim that is refused names nothing:** a work item another session holds, a done
  or archived one, one that does not exist, a session that has ended or does not exist.
- **A session taken for dead is let through,** as its claim is. Through REST its sign of
  life is recorded before the name is judged, as before any refusal of the record, so a
  session that comes back with a name that does not fit is live again, may have its
  lapsed claim back, and is refused the name.
- **`Session` gains `name`:** the `name` of the newest `session-named` that the session
  did. It is absent for a session that did none. A dead and an ended session keep
  theirs.
- **`session-named` is a sign of life,** as every event a session does. Nothing changes
  for that.
- **`WorkItemHeldError` names the holder with its name:**
  `Work item AP-1 is held by session 2 "telegram answers": claim another work item, or ask that session to finish or hand off.`
  For a holder with no name the line is as before. A handoff that marks done a work
  item another session holds sends the same error, and there it names the holder by its
  number alone, as before.

**Who reads the events, and whether `session-named` is in**

| Reader | In or out |
| --- | --- |
| `Sessions`, for a session's `name` | in |
| The sign of life | in, with no change |
| The feed of the Activity page | out: it has no entry, as the feed's rule for a kind it does not know |
| The histories of a work item, a slice and an epic | out: it names none of them |
| The Session page | out: it has no history today, and AP-181, the pages write a session with its name, builds the line of a naming |
| The messages on Telegram | out until AP-182, a message on Telegram names a session with its name |
| The text search | out: a name is not searched |

**Through REST**

- **`POST .../items/{item}/claim` takes `sessionName`** in its body, beside `session`. It
  may be left out.
- **`POST .../items` takes `sessionName` with `claim: true`.** With `sessionName` and no
  `claim: true`, the body does not fit and is refused with 400: a name comes with a
  claim.
- **`sessionName` that is not a string** does not fit, and is refused with 400 at the
  door, as any field of the wrong type. What fits a name is the record's to judge.
- **Both answers gain `sessionName`:** the name the session of the body has after the
  write. It is absent when the body names no session, and when the session has no
  name. So `POST .../items` with a session and no claim has it too.
- **An answer that holds a whole session has its `name`:** `GET .../sessions`,
  `GET .../sessions/{session}`, the `sessions` of `GET .../activity`, and the `sessions`
  and `recentSessions` of `GET /projects/{project}`. It is absent for a session with
  none.
- **The briefing's answer:** each of `claims` gains `heldByName`, each of `deadSessions`
  gains `name`, and `lastHandoff` gains `sessionName`. Each is absent for a session with
  no name. The handoffs of `GET .../handoffs` are as before.
- **The answers that are made from the briefing gain the same:** `deadSessions` and
  `lastHandoff` of `GET /projects/{project}`, and `deadSessions` of `GET .../activity`.
- **A work item's answer, `GET .../items/{item}`:** each of its `claims` gains
  `sessionName`, absent for a session with no name.
- **Every other answer is as before,** the feed's entries among them: AP-181, the pages
  write a session with its name, adds what the pages need.

**The tools**

A session is written by its number, then a space, then its name between quotation
marks: `session 37 "telegram answers"`. With no name: `session 37`.

- **`claim` takes `sessionName`,** which may be left out. Its field says: a name for
  your session, two or three words that say what it works on, given with your first
  claim and again only when its work has changed.
- **`claim`'s text gains a last line.** Named, by this claim or before:
  `Session 44 is named "session names".` Not named:
  `Session 44 has no name yet: pass sessionName with a claim, also with one on the work item you hold.`
- **The briefing:** `held by session 37 "telegram answers"` on a claim's line,
  `session 19 "feed groups", silent since …` on a dead session's line, and
  `Last handoff: session 40 "design docs", at …`. Its first line stays `Session 44.`: a
  session has no name when it starts.
- **`look_up` of a work item:** its first line names the holder with its name:
  `AP-58 feature, started, held by session 15 "commits shown": {title}`.
- **A refused claim** reads as `WorkItemHeldError` above. A takeover of a retrospective
  whose work item a session holds is a refused claim too, and names the holder with its
  name.
- **The other texts that name a session are as before:** the line of a retrospective
  under way and who holds it, also where it is written with the words of `look_up`'s, a
  question another session asked, a held work item that cannot be archived, a handoff
  refused for a work item another session holds, the line for a session taken for
  dead, and the session that wrote a note, such as `- session 7:` in a work item's
  text.

**The skill**

- **`/lead`, under "While working",** gains one entry after the one on claiming: give
  your session a name with your first claim, as `sessionName`, two or three words that
  say what the session works on, such as `session names`; pass it again only when your
  work has changed so much that the name no longer says it.
- **The skill and its template change together:** `.claude/skills/lead/SKILL.md` and
  `templates/skills/lead/SKILL.md`.

**What it may cost**

`Sessions.getAll` reads a project's events once more for the names, as it does for the
endings. On a copy of the real record, the answers that `tools/time-answers.sh` times are
no slower than before by more than 0.05 s each.

## Where it is shown

- **How it is written:** the number, then the name in quotation marks:
  `session 44 "session names"`. On a page the link to the Session page covers both.
- **Everywhere a session is written in full:** the Activity page's live sessions, its
  feed and its timeline's lanes, the Project page, the Item page, the Session page's
  head, the Quality page, the briefing, `look_up`, a refused claim, and the messages on
  Telegram: `AP · session 21 "telegram switch" claimed AP-104 (…)`.
- **A place that writes the number alone,** such as a narrow cell, stays as it is.
- **The newest name is shown, on older lines too.** A line of the feed from before a
  session was named again reads with the name it has now.
- **A naming has no line in the feed.** It comes with a claim, whose line carries the
  name already. The Session page's history has a line for each:
  `session 44 named itself "session names"`.
- **A session with no name** is written as today: `session 44`.

## The tab's title

**What the tab reads**

| When | Title |
| --- | --- |
| From `/lead` until the session has a name | `session 44` |
| Once it has a name | `44 session names` |
| After `/handoff` | `44 handed off` |

**How it is set**

- **A script beside the `/lead` skill,** `tab-title.py`, as the waiting script is: it is
  in `templates/skills/lead/` and is copied with the skill. It takes the session's
  number, and asks the portal for the session's name and state. Changed on 2026-12-07,
  with AP-180: until then it was to take the title's text, which a shell could spoil.
- **It finds the terminal of the Claude Code it runs under** and writes to it the
  sequence that sets a terminal's title. It needs no hook, so "No hooks" in
  [capture](capture.md) stands.
- **It prints one line:** that the title is set, or why it is not. It never stops the
  session: the agent goes on either way.
- **The skills run it:** `/lead` after the briefing and after each claim that gave a
  name, `/handoff` at its end.

**The setting**

- **`CLAUDE_CODE_DISABLE_TERMINAL_TITLE=1`,** in the `env` of the repository's own
  `.claude/settings.json`, which the setup copies from `templates/settings.json`. So
  only sessions in a repository on the portal are changed, and the human has no step
  for it. Changed on 2026-12-07, at the human's word, with AP-180: until then the
  design put it in the human's own settings, for every session on the machine.
- **Without it,** Claude Code writes a title of its own over the session's. Nothing
  else breaks.
- **With it, the human loses two things** in such a repository: Claude Code's own title
  on the tab, and the titles Claude Code makes up for its sessions in the list to
  resume from.

**What the terminal must allow**

- **Windows Terminal with WSL: "Suppress title changes" is off for the profile.** The
  profile that WSL makes for a distribution has it on, as `suppressApplicationTitle`,
  and then no program sets a tab's title, Claude Code neither. The human turns it off
  once for each machine: Settings, the profile, Advanced. On 2026-12-07 the lead did it
  for the human's profile, at the human's word.
- **A tab the human renamed by hand keeps the human's name,** whatever a program
  writes. Clearing the rename gives the tab back to the session's title.

**What was seen, on 2026-12-07**

- **A title reaches the tab.** With "Suppress title changes" off, the human's tab read
  Claude Code's own title, which Claude Code had written over the session's.
- **The setting stops Claude Code's titles.** Claude Code 2.1.339, run in a terminal of
  its own in a folder with the setting in `.claude/settings.json`, wrote no title in a
  short session. In a folder without it, it wrote five.
- **Not seen yet:** a tab that keeps the session's title for a whole session. The first
  session started after AP-180 is built shows it.
- **Other terminals.** It is checked on Windows Terminal with WSL alone. Where the
  script finds no terminal, it says so.
- **The portal does not see the tab.** No page says whether a title shows.

## The terminal's tab reads the session's number and name (AP-180)

**The script**

`templates/skills/lead/tab-title.py`, and its copy `.claude/skills/lead/tab-title.py`,
the same file. Python 3.9 or newer, with its own library alone, as the waiting script.
It is run from the top of the repository:

```
python3 .claude/skills/lead/tab-title.py 44
```

- **It takes one argument, the session's number,** a whole number from 1, and nothing
  else. It takes no title: a name may hold a dollar sign, a backtick or a backslash,
  which a shell would read as its own on the way in. The script asks the portal for the
  name itself.
- **It finds the portal as the waiting script does:** from `.mcp.json` at the top of the
  repository it is in, the url of the server `agents-portal`, which gives the portal's
  address and the project. The address starts with `http://` or `https://`: any other,
  such as one that names a file, is no url of the server.
- **It asks `GET /api/projects/{project}/sessions/{session}` once,** with 3 seconds for
  the answer, and reads `session.state` and `session.name`. It asks nothing else, and
  follows no redirect.

**The title**

| The session | Title |
| --- | --- |
| Has ended, with a handoff | `44 handed off` |
| Has a name, and is live or taken for dead | `44 session names` |
| Has no name, and is live or taken for dead | `session 44` |

- **So one command serves the three moments,** and the title is what the record says:
  after a handoff the portal refused, the session has not ended and the title stays.
- **A character of the name that cannot be shown is left out of the title:** U+0000 to
  U+001F, U+007F to U+009F, U+2028 and U+2029, and half of a two-part character,
  U+D800 to U+DFFF, standing alone. The portal refuses a name with the first of these; a
  portal that is not this one might not, and an escape or a bell would end the title
  early. The portal lets the half of a two-part character through today.
- **A name that is empty, or has nothing left but white space once those are left out,
  reads as no name:** `session 44`.
- **A title is at most 60 characters,** as Python counts them, and is cut there.

**The terminal**

- **It goes up from its own process to its parents:** itself first, then each parent, at
  most 20 processes. For each it asks `ps -o ppid=,tty=,comm= -p <pid>`, with 2 seconds
  for the answer.
- **Only a terminal that `ps` names `pts/` and a number is a tab's,** and its device is
  `/dev/pts/` and that number. Any other is passed over: on WSL the second process from
  the top has the system's console, `hvc0`, which is no tab.
- **The first process with such a terminal gives it.**
- **It stops at the first process whose name is `claude`,** once that process is
  judged: a Claude Code with no tab has none, and the script does not go on to a Claude
  Code above it. So a session that a tester starts from an agent's command does not
  set the title of the human's tab. Tried on 2026-12-07: a command that an agent runs
  has no terminal of its own, and Claude Code, its parent, is named `claude` and has
  the tab's.
- **It stops too** at process 1 or 0, when `ps` fails, is not there, takes longer than
  its 2 seconds or writes nothing that fits, and after 20 processes.
- **It writes the title once:** the bytes ESC `]0;`, the title in UTF-8, then BEL. That
  is the sequence Claude Code itself uses.
- **It never waits on the terminal.** It opens the device for writing without blocking
  and without taking it as its own terminal, and writes once. Bytes written in part
  count as not written, and the script then writes the BEL alone, once, so that the
  terminal does not take what Claude Code writes next into the title.

**What it prints**

One line, on standard output.

| What happens | The line | It ends with |
| --- | --- | --- |
| The title is written | `Tab title set: 44 session names` | 0 |
| No terminal is found | `No terminal found: the tab's title is not set.` | 0 |
| The device cannot be opened or written | `The terminal /dev/pts/6 could not be written: the tab's title is not set.` | 0 |
| The portal does not answer in time, cannot be reached, or answers what cannot be read | `The portal did not answer: the tab's title is not set.` | 0 |
| The portal refuses, such as a session it does not know | `The portal refused: {its line}`, on one line and of at most 200 characters in all | 0 |
| `.mcp.json` is not there or has no url of the server that ends in `/mcp/{project}` | the waiting script's line for it | 0 |
| No argument, more than one, or one that is not a whole number from 1 | `Give the session's number, a whole number from 1, and nothing else.` | 2 |

It ends with 0 whenever the argument fits, because the agent goes on either way: the
title is a help for the human, and no work depends on it. No answer of the portal and no
`.mcp.json` ends it otherwise: one nested too deep to read counts as one that cannot be
read. The terminal is looked for
only after the portal answered.

**The skills**

The command is `python3 .claude/skills/lead/tab-title.py N`, with the session's number,
run from the top of the repository.

- **`/lead` gains a step** after the one on keeping the session's number: set your
  tab's title with the command; whatever it prints, go on.
- **`/lead`'s entry on the session's name gains a sentence:** after a claim to which you
  gave a name, run the command again.
- **`/handoff` gains a step** after the one on a refused call, once the portal has
  confirmed the handoff: run the command, and go on if the script is not there.
- **Each skill and its template change together.** The `/handoff` skill and its template
  are held equal by a test from now on, as the other two are.

**The settings**

`templates/settings.json` and its copy `.claude/settings.json` become:

```json
{
	"env": { "CLAUDE_CODE_DISABLE_TERMINAL_TITLE": "1" },
	"permissions": {
		"allow": [
			"Bash(python3 .claude/skills/lead/wait-for-answer.py *)",
			"Bash(python3 .claude/skills/lead/tab-title.py *)"
		]
	}
}
```

- **The second entry lets the script run with no prompt,** as the first does for the
  waiting script. The `*` cannot hold the argument to a number: the script checks it
  itself.
- **Only a session started with the setting was tried.** A session started before the
  settings changed is taken to keep Claude Code's titles until it ends.

**Setting up a repository**

- **The script is copied with the skill,** beside the waiting script, and the settings
  with their new lines: [the API and the tools](api-and-mcp.md), "Setting up a
  repository", lists both.
- **A repository set up before is set up again for them.** Where its
  `.claude/settings.json` holds more than the template's, the agent that sets it up
  adds the `env` key and the entry and keeps the rest.
- **[Running the portal](../running/running.md) gains a section, "The tab's title":**
  what a tab reads, "Suppress title changes" in Windows Terminal, a tab renamed by
  hand, and the setting.

**Left out**

- A terminal inside tmux or screen: the title goes to the pane, not to the tab.
- A system whose `ps` names a tab's terminal otherwise, such as macOS: there the
  script finds no terminal.
- A Claude Code that `ps` does not name `claude`: there the script may go up to a
  Claude Code above it.
- A check by the portal that a title shows.

## Left out

- Claude Code's own name for a session, the one `/rename` gives: an agent at the
  terminal cannot set it.
- A name for a sub-agent.
- A name the human gives or changes, on a page or on Telegram.
- The way Claude Code offers for a title, a hook that answers with the sequence: a hook
  at a session's start knows neither the session's number nor its name.

## The work items

Agreed on 2026-12-07. They are on the portal, in slice 20, "You tell the sessions apart
by name, on a page and on a tab".

1. **AP-179, a session is given a name when it claims work.** `sessionName` on `claim`,
   the event, the name in the answers, the briefing, `look_up` and a refused claim, and
   the skill's line. You see nothing new on a page yet; the agents read the names.
2. **AP-180, the terminal's tab reads the session's number and name.** The script, the
   skills' lines, the setting and the docs. You see which tab is which session.
3. **AP-181, the pages write a session with its name.** You tell the live sessions apart
   on the Activity page, and everywhere else a session is named.
4. **AP-182, a message on Telegram names a session with its name.** You tell the
   sessions apart on your phone too.
