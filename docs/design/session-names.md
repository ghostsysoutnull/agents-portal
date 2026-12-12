# Session names

Design part 15. Agreed on 2026-12-07, with AP-177. The name given with a claim is built,
with AP-179, the terminal's tab reads it, with AP-180, and the pages write it, with
AP-181, and the messages on Telegram write it, with AP-182. The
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
- **The `/lead` skill tells the agent** to pass a name with its first claim, and to name
  its session again each time its work moves to another activity, such as from a design
  to its build or from a build to its check. The new name goes with its next claim.
  When it goes on with the work item it holds, it claims that work item again, with the
  new name. Changed on 2026-12-08, with AP-181, at the human's word:
  until then the skill said to pass a name again only when the work had changed so much
  that the name no longer said it, which held an agent back from a new name.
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
| The Session page | out with AP-179; in since AP-181, the pages write a session with its name, which reads each naming for the sentences under the page's head |
| The messages on Telegram | in since AP-182: a session's line reads `Session 56 · telegram formatting`, and a question's first line `session 56 "telegram formatting"`, its name in bold; docs/design/telegram-formatting.md has the rules |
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
  claim and again each time its work moves to another activity, with your next claim
  or with a claim of the work item you hold.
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
  say what the session works on, such as `session names`; name it again each time your
  work moves to another activity, such as from a design to its build or from a build to
  its check: pass the new name with your next claim, or, when you go on with the work
  item you hold, claim it again with the new name.
- **The skill and its template change together:** `.claude/skills/lead/SKILL.md` and
  `templates/skills/lead/SKILL.md`.

**What it may cost**

`Sessions.getAll` reads a project's events once more for the names, as it does for the
endings. On a copy of the real record, the answers that `tools/time-answers.sh` times are
no slower than before by more than 0.05 s each.

## Where it is shown

- **How it is written:** the number, then the name in quotation marks:
  `session 44 "session names"`. On a page the link to the Session page covers both,
  and since AP-201 the name stands there in a small box, with no quotation marks.
- **Everywhere a session is written in full:** the Activity page's live sessions, its
  feed and its timeline's lanes, the Project page, the Item page, the Session page's
  head, the Quality page, the briefing, `look_up`, a refused claim, and the messages on
  Telegram: `AP · session 21 "telegram switch" claimed AP-104 (…)`.
- **A place that writes the number alone,** such as a narrow cell, stays as it is. The
  tables with a column "Session" are not such a place: "Now" and "Recent sessions" on
  the Project page, and the table of the dead sessions on the Project and the Activity
  page, write the name beside the number. The human agreed the first two on the sample
  of AP-181 on 2026-12-08, and the dead sessions' table is of the same kind. They are
  where the sessions are told apart.
- **The newest name is shown, on older lines too.** A line of the feed from before a
  session was named again reads with the name it has now.
- **A naming has no line in the feed.** It comes with a claim, whose line carries the
  name already. The Session page says each naming in one sentence under its head:
  `Named itself "session names" at 09:02:44.` Changed on 2026-12-08, with AP-181, on
  the sample: the page has no history, where a line of each naming was to stand.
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

## The pages write a session with its name (AP-181)

The sample is [samples/session-names-look.html](samples/session-names-look.html): five
real pages of 2026-12-08, stacked in one file, with each name written in. The human
agreed it on 2026-12-08. Spacing and colours are the sample's. Its amber on a name was
meant as the sample's own mark, to find the names, and was not built with AP-181. The
human had taken it for the look. The look is another since AP-201: "The name stands in
a small rounded box" below.

**How a page writes a session**

- **A session written in words is followed by its name:** after `session 44` or
  `Session 44` come a space and the name, inside the same link. This doc writes it as
  plain text does, between quotation marks: `session 44 "session names"`. On a page the
  name stands in a box, with no quotation marks, as below. The capital is the place's
  own, as before.
- **The name is the newest one,** on every line, older lines too.
- **A session with no name is written as before.**
- **A name is escaped as any text of the record.** It may hold `<`, `&` and `'`, and
  never `"`: "What fits a name" above.
- **A name stays on one line,** as in the sample. The table "Now" is the one place
  where it may break, since its panel is half a page wide.
- **The name stands in a small rounded box beside the number,** with no quotation
  marks: with the name in the page's white, not bold, a little smaller than the number,
  and not underlined. The number keeps the colour and
  the weight it had, and the link's underline runs under the number alone. The link
  still covers both, so a click on the box opens the Session page too. Changed on
  2026-12-08, with AP-201, a session's name is amber, a look the human did not choose:
  the human chose the box among five looks on the sample
  [samples/session-name-apart-look.html](samples/session-name-apart-look.html), its
  look D. Before it, AP-196, a session's name reads in the same bold and colour as its
  number, had built amber on an answer tapped on Telegram that was not the human's
  choice, and AP-181 had built the number and the name as one blue block.
- **The box is green, like the Matrix, and it glows and gleams.** The human asked for
  it on a second portal on 2026-12-08, after the sample, which shows a plain grey box:
  a dark green box with a green edge and a soft green halo, always. A band of green
  light crosses the box once each time the page shows new content: every 5 seconds on
  the Activity page, with the pulse of the word "Live", and once when another page
  opens. Under the pointer the edge and the halo of a link's box get brighter. When
  the system asks for less motion, the band does not run. At rest the band's edge stays
  in the box, as a faint green tint at its right end: the human tested the look with
  it. A style gets no test, so none pins the box, the band or the underline. The
  colours are in the code.
- **In the table "Now" the box stands under the number,** on a line of its own, and
  the name may break inside it, as the sample has it.
- **Where a session is written as plain text, the name keeps its quotation marks,**
  since no box can stand there: the pointer of a stretch of the Item page's Time bar,
  the browser tab's title of the Session page, and the four lines of the question
  dialog, which its script writes as plain text in the line's own colour.
- **In a sentence on a naming, the name stands in its box,** with no quotation marks:
  `Named itself` and the time read as the paragraph does, and the sentence breaks
  between words as any text.

**The places that write the name**

| Page | Place | Words |
| --- | --- | --- |
| Activity | The head of a timeline's lane | `Session 55 "names on pages"` |
| Activity | "Work": the column "Held by", and who did the last thing that happened | `session 55 "names on pages"` |
| Activity | "Sessions": the head of a live session's card | `Session 55 "names on pages"` |
| Activity | "Sessions": the table of the dead sessions, column "Session" | `19 "feed groups"` |
| Activity | The feed: the column of who, for every kind of line that names a session, a commit's and a question's among them | `session 55 "names on pages"` |
| Activity | The feed: the sentence of a question answered on Telegram or on the page | `question 108 of session 55 "names on pages" was answered on the page: Z` |
| Activity | The question dialog: its head, its line on the terminal, and what it says after an answer | below |
| Projects | The column "Last handoff" | `session 52 "portal's own folder", 11:07:29, 2 h ago` |
| Project | "Now": the table of the live sessions and the table of the dead ones, column "Session" | `55 "names on pages"` |
| Project | "Last handoff": the head of the card | `Session 52 "portal's own folder"` |
| Project | "Started": the column "Held by" | `session 57 "setup guide design"` |
| Project | "Recent sessions": the column "Session" | `55 "names on pages"` |
| Project | The search: a handoff that was found | `handoff of session 52 "portal's own folder", at 11:07` |
| Item | The closing note and each note: who wrote it | `10:08:04, session 50 "questions on activity"` |
| Item | "Time": the column "Held by", and the pointer of each stretch of the bar | `session 50 "questions on activity"` |
| Item | "Commits": the column of who | `session 50 "questions on activity"` |
| Item | "History": the column of who | `session 50 "questions on activity"` |
| Session | The browser tab's title, the head, and the head of the handoff's card | `Session 50 "questions on activity"` |
| Session | One sentence for each naming | below |
| Quality | "Retrospectives": the column "Started by", the line of who holds one, and the line that says one is under way | `held by session 56 "telegram formatting"` |
| Retrospective | Who holds it, who started it, and the column of who in "History" | `started by session 56 "telegram formatting" at 11:17` |
| Slice, Epic | "History": the column of who | `session 50 "questions on activity"` |

**The places that keep the number alone**

- **The Item page's "Cost":** the marks in the column "Session".
- **The Session page's top line,** `Session 50` right above the head, which says the
  name.
- **The page for a session that does not exist:** `Project AP has no session 99.`

**What the sample could not show, and is built by the same rule**

- **The tables of the dead sessions,** on the Activity and the Project page: no session
  was dead on 2026-12-08. They are the same kind of table as "Now", with the number
  under "Session", so they write the name beside it too.
- **The Quality, Retrospective, Slice and Epic pages and the search:** a session
  written in words there gets its name, as the first rule says.
- **The question dialog,** which opens at a click.
- **The Projects page,** which AP-18, the Projects page, built on the same day: its
  column "Last handoff" writes a session in words, so it gets the name.

**The Session page**

- **The browser tab's title** is `Session 50 "questions on activity"`, and the head is
  `Session 50 "questions on activity"` with the agent after it, as before.
- **Each naming is one sentence,** in the paragraph under the head, after the sentence
  on how the session ended or was last seen: `Named itself "questions on activity" at
  09:02:44.` The time is written as that paragraph writes "Started at": the time of
  day, with the date before it when it is not the day of the answer. The sentences are
  oldest first. A session that never named itself has none.

**The question dialog on the Activity page**

Built with AP-119, after this design was agreed, so it was in no list. A session is
written in words in four places of it, and each gets the name:

- **The head:** `· session 56 "telegram formatting", on AP-192 (…) · waits for 3 min`.
- **The line for a question with no option line:**
  `Answer at the terminal of session 56 "telegram formatting".`
- **After an answer:** `Answered: A. Session 56 "telegram formatting" goes on with it.`
- **After a click on a question that is closed:**
  `It was closed: session 56 "telegram formatting" asked again.`

**In the record**

- **`Sessions.getNamings(projectKey, number)`** gives each `session-named` that the
  session did, oldest first, as `name` and `at`, the time of the event. A session that
  did none gives an empty list. A session that does not exist is refused with
  `UnknownSessionError`: it asks `Sessions.get` first, which reads the project's
  events as it always does, and then reads them once more for the namings.
- **Nothing else of the record changes.** A name equal to the one the session has adds
  no event, as before, so it is no naming.

**Through REST**

A name stands beside the number, as "In the record" at the top says, and is absent for
a session with no name. Each name is the one the session has when the answer is made.

| Answer | What it gains |
| --- | --- |
| `GET .../activity` | `sessionName` on each entry of `feed` that has `session`; `heldByName` on each of `work.started` that has `heldBy`, and `sessionName` on its `last`; `sessionName` on each of `questions` |
| `GET /standings` | `sessionName` on each project's `lastHandoff` |
| `GET /projects/{project}` | `heldByName` on each of `startedItems` that has `heldBy` |
| `GET .../search` | `sessionName` on each handoff that was found |
| `GET .../items/{item}` | `sessionName` in the `actor` of each of `notes` and of `history` that a session did; `sessionName` on each of `commits` that has `session` |
| `GET .../sessions/{session}` | `namings`, as `Sessions.getNamings` gives them. Its `handoff` gains nothing: the card's head takes the name from `session.name` of the same answer |
| `GET .../retrospectives` | `sessionName` and `heldByName` on each retrospective |
| `GET .../retrospectives/{number}` | the same on `retrospective`; in `history`, `sessionName` in the `actor` of an event that a session did, and on an entry that has `session` |
| `GET .../slices/{number}`, `GET .../epics/{number}` | `sessionName` in the `actor` of each of `history` that a session did |
| `POST .../questions/{number}/answer-on-page` | `sessionName` on `question` |
| `GET .../questions` | `sessionName` on each question whose session has a name, since AP-182, for the question's message on Telegram |

- **Every other answer is as before:** the `runs` of a work item, whose session the
  page writes by its number alone, the findings, whose session no page writes, the
  entries of a timeline's `happened`, which the lane's own head names, the events of
  `GET .../events`, and the briefing, which has its names since AP-179.
- **The names are added where the answer is made, in `src/api/`.** The feed of the
  record, `ActivityFeed`, gives its entries as before.

**Who else reads the same, and whether the name is in**

| Reader | In or out |
| --- | --- |
| The messages on Telegram for what happens, which `TelegramLines` writes from the feed of `GET .../activity` with the feed's own code, `FeedLines` | out: each reads as before, with the number alone, until AP-182, a message on Telegram names a session with its name. `FeedLines` is told whether to write the names: the pages say yes and `TelegramLines` says no, so the `sessionName` that an entry now carries is not written there |
| The question's message on Telegram and its last line | out, until AP-182 |
| The timeline's row "what happened" | out: it writes no session |
| The tools' texts: the briefing, `look_up`, a note's writer, a retrospective's lines, the search | out: as AP-179 left them, but for the text of one field of `claim`, below |
| The terminal tab's title | out: it reads the session's own answer, as before |

**Naming a session again**

The human chose on 2026-12-08 that an agent names its session again each time its work
moves to another activity. Three texts change with it, and nothing else:

- **The `/lead` skill and its template,** `.claude/skills/lead/SKILL.md` and
  `templates/skills/lead/SKILL.md`, the same lines in both: "The skill" above has them.
- **The text of `claim`'s field `sessionName`,** in `src/mcp/claim-tool.ts`: "The
  tools" above has it.

What the record does with a name is as AP-179 built it.

**What it may cost**

Each answer of the table above reads the project's events once more, for the names, and
the session's answer once more again, for its namings. On a copy of the real record
grown to 100,000 entries, the answers that `tools/time-answers.sh` times are no slower
than before by more than 0.05 s each. Before, on 2026-12-08: the Activity answer 0.198 s,
the project's 0.111 s, a work item's 0.154 s, the retrospectives' 0.182 s, a
retrospective's 0.533 s, a session's 0.063 s, a slice's 0.023 s and the timeline's
0.166 s. After, on the same day and the same copy: 0.166 s, 0.081 s, 0.140 s, 0.126 s,
0.454 s, 0.055 s, 0.019 s and 0.144 s, so none is slower. The tool times neither an
epic's answer nor the search's. They were timed by hand, the middle of five, on the
record as it is, of 44,000 entries: before, on the running portal, the search for one
word 0.009 s and an epic 0.010 s; after, on a second portal with a copy of that record,
0.008 s and 0.010 s.

**Where each fact was read**

- **Which places write a session, and from which answer:** a search of `src/pages/` for
  `sessionLink`, `sessionText` and the words `session` and `Session` written without
  them, on 2026-12-08.
- **A page reads its answer from the REST addresses, inside the portal:** `Pages.#read`
  in `src/pages/pages.ts`.
- **Telegram's messages are written from the Activity answer's feed, with the feed's
  words:** `src/telegram/project-pass.ts` and `src/telegram/telegram-lines.ts`.
- **The Session page has no history:** its real page on 2026-12-08, which has the
  sections "Work items held", "Runs", "Cost and time" and "Handoff".
- **A naming comes right before its claim:** session 50 claimed AP-119, the question
  answered on the Activity page, at 09:02:44, the time the sample gives its naming.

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
   on the Activity page, and everywhere else a session is named. Built on 2026-12-08.
4. **AP-182, a message on Telegram names a session with its name.** You tell the
   sessions apart on your phone too.
