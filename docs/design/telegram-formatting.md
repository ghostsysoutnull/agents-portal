# Research: how the Telegram messages could read better

A study for AP-192, made on 2026-12-08 at the human's word: "the Telegram messages are too
raw". It says how the messages look today, what Telegram offers, the proposal, and what the
human chose on real samples.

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
