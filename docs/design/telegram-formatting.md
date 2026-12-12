# Research: how the Telegram messages could read better

A study for AP-192, made on 2026-12-08 at the human's word: "the Telegram messages are too
raw". It says how the messages look today, what Telegram offers, the proposal, and what the
human chose on real samples.

Status: the look is agreed, and built with AP-193, AP-200 and AP-182.

## How they look today

Every message is sent as plain text, with no formatting. There are three kinds.

**What happens,** a few lines at a time, without a sound:

```
AP · session 56 finished AP-45 (Restarting the portal's service says it answers before it does)
   A restart of the portal's service says OK only once the new portal answers.
AP · 3 commits were pushed to origin/main
AP · session 56 claimed AP-192 (Research how the Telegram messages could be formatted better)
```

**A question,** which rings, with a button for each option:

```
AP · session 56 asks, on AP-192 (Research how the Telegram messages could be formatted better)

1. What next for session 56?
A. ⭐ AP-186, the timeline slice checked as a whole: ...
B. ...
Z. All my preferences (A).
                                          [A] [B] [C] [Z]
```

Once it is settled, the buttons go and a line is added, such as "Answered at the terminal."

**One-liners:** "The Agents Portal is connected.", "Telegram is on for AP, Agents Portal."

## Why they read as raw

- **Everything has the same weight.** The project, who did it, the work item's id and its
  title are one run of text, so the eye finds nothing first.
- **The same words come again on every line.** "AP ·" and "session 56" open each line of
  a message that is all one project and often one session.
- **The second line is pushed in with spaces,** which a phone's font does not line up.
- **A question's text is the terminal's,** so any `**`, backticks or Markdown list marks
  show as they are typed.
- **A question's state is a plain line** at the end, easy to miss.

## What Telegram offers

From the Bot API docs, read on 2026-12-08 (Bot API 10.5):

- **Bold, italic, underline, strikethrough, monospace (`code`), a block of code, a quote
  and a quote that opens on a tap** ("expandable"), a link on a word, and a spoiler.
- **Three ways to ask for them:**
  - **Entities:** the text is sent as it is, with a list of where each style starts and
    how long it runs, counted in UTF-16 units. Nothing in the text needs escaping. The
    portal already counts in UTF-16 units to cut a question's text.
  - **HTML:** `<b>`, `<i>`, `<code>`, `<blockquote expandable>` and so on, with `<`, `>`
    and `&` escaped in every text an agent wrote. One forgotten escape and Telegram
    refuses the whole message, which the portal then logs and leaves out.
  - **MarkdownV2:** 18 characters to escape, among them `.`, `-` and `(`, which every
    text the portal sends is full of. Not worth it.
- **Rich messages** (Bot API 10.1, June 2026): a message with headings, lists and tables,
  sent from Markdown or HTML in one call. It could show a question's own Markdown as it
  is meant. It is new, needs its own call, and has not been tried here.
- **Buttons can have a colour:** green, blue or red (Bot API 9.4). The option marked ⭐
  could be the green one.
- **Limits:** 4,096 characters a message, after the styles are taken out. A change of a
  message (`editMessageText`) takes the same styles.

## A proposal

The words stay the feed's own, as the design says. Only their look changes.

**What happens:** the project once, in bold, at the top. Then a line for each thing, the
id in monospace and the title after it. A finish's closing note in a quote that opens on
a tap, so a long note takes one line until it is opened. The lines of one session are
kept together under its number.

Below, `*…*` stands for bold, `` `…` `` for monospace and `▌` for the quote's bar:

```
*AP · Agents Portal*
session 56 finished `AP-45` Restarting the portal's service says it…
▌A restart of the portal's service says OK only once the new portal answers.
session 56 claimed `AP-192` Research how the Telegram messages could be…
3 commits were pushed to origin/main
```

**A question:** a bold first line that says who asks and on what, the question's text
with its Markdown turned into Telegram's bold, monospace and lists, the ⭐ option's button
in green, and the line that says how it was settled in italic.

**One-liners:** the project's name in bold, nothing else changed.

**How:** with entities, so that no text an agent wrote can make Telegram refuse a
message. A small part of the code turns a line's parts into text and entities. The
question's Markdown is read for bold, monospace and lists alone, and anything else is
left as typed.

## What the human chose

On 2026-12-08 the human chose from 11 samples sent to their Telegram. Telegram sets no space between lines and no colour of a
background, so space comes from blank lines and a box from a block of code.

- **What happens:** grouped by session, as above, with a mark for each kind of line (✅ a
  finish, ▶️ a claim, ⬆️ a push) and a blank line between entries. A finish's closing
  note is in a quote that opens on a tap.
- **A question:** the bold first line, the question in bold, then each option in a grey
  block of its own, one under the other, and the letter buttons below, the ⭐ option's
  button green. Once settled, the buttons go and a line in italic says how.
- **How:** with entities, as proposed, so that nothing an agent wrote is escaped.
- **Left open:** the marks for the other kinds of line, such as a session found dead,
  and how a question's own Markdown is read, settle in the design of the work item that
  builds it.

More: the samples were sent by a script in the session's scratch folder, not kept; the
look is the one written above.

## The rules for AP-193

AP-193 builds the look above. It is a change of look: the messages say what they said,
and only how they look changes, so the samples are the look and these rules say only
what the samples cannot show. "A change of look only" in
[the build guidelines](../build/guidelines.md) has the steps.

**Every message**

- **The styles are sent as entities,** with offsets and lengths in UTF-16 units, never
  as HTML or Markdown. A message that changes, `editMessageText`, sends its entities too.
- **No entity runs past the text's end,** also when a text is cut to fit its length.
- **The words do not change.** Each line says what the feed says, as before: only marks,
  styles, blank lines and the order of the lines are new.

**What happened**

- **The first line is the project, in bold:** its key and name, such as
  `AP · Agents Portal`, as the switch's message names them. Then a blank line.
- **A session's lines stand under a line with its number and name, in bold,** such as
  `Session 56 · telegram formatting`, or `Session 56` for a session with no name (AP-182).
  That line comes again each time the session changes from the line before, so the
  lines stay in the order they happened. A line with nobody, such as a push, has no
  such line above it.
- **Each line starts with a mark for its kind:** 👋 took the lead, 🏁 handed off, ⚠️
  found dead, ↩️ came back, ▶️ claimed, ✅ finished, 🐞 filed a defect, ⬆️ pushed, and
  since AP-294 💬 told you, for [a message from an agent](agent-messages.md). The
  "who" that the line started with is in the session's line above it instead.
- **A work item's id is in monospace,** where the line names one.
- **A finish's closing note and a handoff's "done"** stand on the next line in a quote
  that opens on a tap, as before cut to their first words. The three spaces before them
  go.
- **A message from an agent has its text under its line,** since AP-294, in a quote
  that is open and needs no tap, whole and with its line breaks.
- **A blank line stands between entries** and before each session's line.
- **The line that says some things were not sent** comes last, in italic.

**A question**

- **The first line names who asks:** `AP · session 56 "telegram formatting" asks, on
  AP-192 (title)`. Only the session's name, between the double quotes, is bold, and the
  id is in monospace. A session with no name has nothing bold there. Agreed by the human
  on a test message on 2026-12-08, with AP-182.
- **Option lines and numbered lines are told as the Activity page tells them:** an
  option line matches `^\s*[A-Z]\.\s`, a numbered line `^\s*[0-9]+\.\s`
  ([the Telegram page](telegram-page.md)).
- **Each option line is a block of code of its own,** a grey box, one under the other;
  Telegram shows "copy code" on each, and no bot can take it off. A line that is not an
  option line and stands right above one gets a blank line after it (AP-200). A
  numbered line is bold. Every other line is as typed.
- **A question whose text has no option line** is plain text under its first line.
  Until AP-306 a question with no options recorded was plain text too, whatever its
  text held.
- **The button of each option whose line holds ⭐ is green** (`style` set to `success`).
  When no option line holds ⭐, the Z button is green, if there is one. The other
  buttons have no colour.
- **In a message with a row of buttons for each of several questions,** since AP-306,
  green marks the option chosen, which is the ⭐ option at first. Z has no colour, and
  Send is blue (`primary`) when every question has a choice.
  [Part 25](telegram-question-buttons.md) has it.
- **The line that says how a question was settled is in italic.**
- **A question cut to fit** keeps its styles up to the cut, and the line that says the
  rest is at the terminal is in italic.

**The one-liners**

- **"Telegram is on for AP, Agents Portal."** and its twin "Telegram is off for …" have
  the project's key and name in bold. The other one-liners, and the bot's answers to a
  typed reply, do not change.
- **A work item's id in monospace inside a bold line** is taken by Telegram, which shows
  the id in monospace alone: tried on the real bot on 2026-12-08.
