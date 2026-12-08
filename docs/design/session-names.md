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
  in `templates/skills/lead/` and is copied with the skill. It takes the title's text.
- **It finds the terminal of the Claude Code it runs under** and writes to it the
  sequence that sets a terminal's title. It needs no hook, so "No hooks" in
  [capture](capture.md) stands.
- **It prints one line:** that the title is set, or that it found no terminal. It never
  stops the session: the agent goes on either way.
- **The skills run it:** `/lead` after the briefing and after each claim that gave a
  name, `/handoff` at its end.

**The setting**

- **`CLAUDE_CODE_DISABLE_TERMINAL_TITLE=1`,** in the `env` of `~/.claude/settings.json`,
  beside the ones that switch telemetry on. The human agrees to it once for each
  machine, and the setup guide and [running the portal](../running/running.md) name it.
- **Without it,** Claude Code writes a title of its own over the session's. Nothing
  else breaks.
- **With it, the human loses two things:** Claude Code's own title on the tab, and the
  titles Claude Code makes up for its sessions in the list to resume from.

**What is not known**

- **Whether the title shows and holds.** On 2026-12-07 session 44 wrote a title to its
  own tab's terminal and the write went through. Nobody has yet seen the tab keep it
  for a whole session with the setting on. The work item that builds the title starts
  with that check, by the human looking at a tab, and stops if it fails.
- **Other terminals.** It is checked on Windows Terminal with WSL alone. Where the
  script finds no terminal, it says so.
- **The portal does not see the tab.** No page says whether a title shows.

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
