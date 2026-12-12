# A choice for each question on Telegram

Design part 25. Agreed on 2026-12-12, with AP-302, on a sample the human agreed that
day. Not built yet: "The work items" below has what builds it. [The scope](../scope/scope.md),
"Telegram", "Questions", says what it is, and this doc says how it works. It changes
"The options, and a message with several questions" of
[part 11](telegram-questions.md).

## Why

A message with several numbered questions reaches Telegram with one button, Z. Part 11
chose that: a button could not carry an answer such as "1a 2b", so the rest was typed.
This project's agents ask most things as numbered questions that end with an option Z,
so the one button is common:

- **106 of this project's 333 questions** had only the button Z, and 10 of Island
  City's 26, counted from `GET /api/projects/<key>/questions` on 2026-12-12.
- **71 of the 106 held several numbered questions,** as designed.
- **35 held one question** whose letters should have been buttons: the agent passed the
  wrong options. 10 more questions had option lines and no button at all.

So away from the desk you take every starred option with Z, or you type.

## What is new for the portal

- **The buttons come from the question's text,** not from the options the agent
  passed. The Activity page reads the text in the same way already.
- **A message with several numbered questions has a row of buttons for each,** a
  button Send, and Z.
- **A tap can change the buttons** in place of answering.
- **One new call to Telegram:** `editMessageReplyMarkup`.
- **Nothing new is recorded.** A choice that is not sent is kept nowhere but in the
  buttons.

## How the text is read

As the dialog on the Activity page reads it: [part 13](telegram-page.md), "The
question, opened".

- **An option** is a line that starts with a capital letter, a full stop and a space.
- **A numbered question** is a line that starts with a number and a full stop, with an
  option line other than Z under it before the next numbered line. Those options are
  its own.
- **A text with two numbered questions or more** gets the rows below.
- **A text with one numbered question or none, and with option lines,** gets one row,
  a button for each option line, as today. A tap answers at once with the letter.
- **A text with no option line** gets a button for each option the agent passed, as
  today, or none.

## Several questions: the message

The sample the human agreed on 2026-12-12 was a real question of session 88 with three
numbered questions, sent to the human's chat by a script. The text of the message
stays as it is today.

- **A row for each numbered question,** in the order of the text. A button reads the
  question's number and the option's letter: `1A`, `1B`.
- **The message arrives with each question's ⭐ option chosen.** A chosen button is
  green and reads `✓ 1A`. A question with no ⭐ option has none chosen.
- **The last row holds Z and Send.** Z is there when the text has an option line Z.
- **Send reads what it sends:** `Send 1A, 2A, 3A`. It is blue when every question has
  a choice.
- **The green of today's ⭐ button stays where it was:** the ⭐ options are the ones
  chosen at first. After a tap, green says what is chosen, and the ⭐ stays in the text.

## Several questions: the taps

- **A tap on an option chooses it** in place of the one chosen in its row. The buttons
  change at once, with no sound, and Send reads the new answer.
- **A tap on the option that is chosen** changes nothing.
- **A tap on Send answers** with the choices, in the order of the questions' numbers:
  `1A, 2B, 3A`. It is the form the Activity page sends.
- **A tap on Send while a question has no choice** answers nothing. The bot says for a
  moment which is missing: `Choose an option for question 2 first.`
- **A tap on Z answers `Z` at once,** whatever is chosen.
- **A typed message answers as today,** whatever is chosen.
- **Once answered, here or elsewhere,** the message loses its buttons and gains its
  last line, as today: `Answered on Telegram: 1A, 2B, 3A`.
- **A tap after that** gets the question's last line for a moment, as today.

## Where a choice is kept

- **In the buttons.** Each button carries the choices as they stand after its tap, and
  Send carries the choices as they stand. The portal keeps nothing between two taps.
- **So a restart of the portal loses no choice,** and no page shows a choice that is
  not sent.
- **Two taps in the same second** can lose the first: the second button still carried
  the choices from before it. The buttons and Send show what holds.

## The tool and the skill

- **`ask` stays as it is,** and still takes `options`. A skill of an older setup that
  passes the one option `Z` gets the rows too, since the text decides.
- **The `/lead` skill no longer says to pass the letters, or the one option `Z`.** It
  says to write each numbered question on a line that starts with its number and a
  full stop, and each option on a line that starts with its capital letter, a full
  stop and a space. `options` is passed only for a question whose options are not such
  lines.
- **The Activity page gives a box to every option line,** also of a question asked
  with no options. Today such a question has no box to click. This was not in the
  sample: it is the same mistake of an agent, seen on the page.

## What Telegram does

Tried on 2026-12-12 with the real bot, on the sample's message:

- **A `sendMessage` with four rows of buttons** is taken, with `style` as `success`
  for green and `primary` for blue.
- **`editMessageReplyMarkup`** with `chat_id`, `message_id` and a new `reply_markup`
  changes the buttons alone. Its answer's `result` is the message, with its
  `reply_markup`.
- **The same call with the buttons as they are** is refused: `400 Bad Request: message
  is not modified: specified new message content and reply markup are exactly the same
  as a current content and reply markup of the message`. The portal takes that for
  done, and logs no failure.

Not tried: how many rows and buttons Telegram takes at most. The rules of the build
say what a text with more gets.

## What it costs

- **Nothing more at a pass:** the sender reads what it read.
- **A tap on an option is two calls to Telegram,** one that changes the buttons and one
  that answers the tap. The record is read once, to find the question.

## What changes in the other docs when it is built

- **[Part 11](telegram-questions.md):** "The options, and a message with several
  questions", "On Telegram", the `/lead` skill's lines under AP-146, and the buttons
  and the tap under AP-117 and AP-118.
- **[Part 13](telegram-page.md):** a question asked with no options, and the line under
  "Left out" on choosing the options from `options`.
- **[Telegram's formatting](telegram-formatting.md):** which button is green.
- **The `/lead` skill and its template.**

## The work items

Each changes the docs it touches.

| Work item | What it gives |
| --- | --- |
| AP-306, a message with several questions has buttons for each on Telegram | The buttons from the text, the rows, the taps, Send and Z. A single question gets its letters whatever the agent passed. Checked with the real bot on a second portal. |
| AP-307, agents write options as lines, and the Activity page gives each a box | After AP-306. The skill and its template, checked with real sessions that ask, and the dialog on the Activity page for a question asked with no options. |

## Left out

- **A box to type in on Telegram:** a typed message answers already.
- **Options in small letters,** such as `a.`: the skill says capital letters, and such
  a line gets no button, as today.
- **Choosing on the Activity page with the ⭐ options chosen at first.** The dialog
  stays as it is: nothing is chosen until a click.
- **The rules in full,** such as what a button carries and the most rows: they are
  written here when the first work item is built.
