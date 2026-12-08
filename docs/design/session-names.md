# Session names

Design part 15. Agreed on 2026-12-07, with AP-177. Not built yet. The
[scope](../scope/scope.md), row "Session names", says what a name is for, and this doc
says how it works.

The exact rules of each work item are written into this doc when the work item is
built, as in parts 10 and 11.

## What a name is

- **Two or three words that say what the session works on,** such as "session names".
  The agent chooses them.
- **One line of 1 to 30 characters,** counted after the spaces at its ends are cut. The
  portal refuses any other, and a line break in it.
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
  added with the claim's own events.
- **A name equal to the one the session has adds no event.**
- **A session's name is the one of its newest `session-named`.** The record keeps each.
- **An answer that names a session by its number gives the name beside it,** and leaves
  it out for a session with none.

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
