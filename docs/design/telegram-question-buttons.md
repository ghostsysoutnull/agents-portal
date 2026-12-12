# A choice for each question on Telegram

Design part 25. Agreed on 2026-12-12, with AP-302, on a sample the human agreed that
day. Built on 2026-12-12: the buttons on Telegram with AP-306, and the `/lead` skill's
wording and the boxes on the Activity page with AP-307.
[The scope](../scope/scope.md), "Telegram", "Questions", says what it is, and this doc
says how it works. It changes "The options, and a message with several questions" of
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
- **A text with two numbered questions or more** gets the rows below. With more than
  8 questions, or more than 8 options under one, it gets the buttons the agent passed,
  as today.
- **A text with one numbered question or none, and with option lines,** gets one row,
  a button for each option line, as today. A tap answers at once with the letter.
- **A text with no option line** gets a button for each option the agent passed, as
  today, or none.

## Several questions: the message

The sample the human agreed on 2026-12-12 was a real question of session 88 with three
numbered questions, sent to the human's chat by a script. The text of such a message
stays as it is today.

- **A row for each numbered question,** in the order of their numbers, as Send reads
  them. A button reads the question's number and the option's letter: `1A`, `1B`.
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

- **`ask` takes what it took,** `options` among it. A skill of an older setup that
  passes the one option `Z` gets the rows too, since the text decides. Only the tool's
  words on when to pass options change.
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

- **The largest set of buttons the rules allow** is taken: 9 rows and 66 buttons, 8
  rows of 8 and a row of 2, each with 31 bytes of `callback_data`. It was sent with no
  sound and deleted at once.
- **An `editMessageText` with a new text and `reply_markup` as `{"inline_keyboard":
  []}`, of a message that had no buttons,** is taken. It was tried on a message sent
  with no sound and deleted at once.

Not tried: what Telegram takes beyond that.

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
- **[Telegram's formatting](telegram-formatting.md):** which button is green, that Z
  has no colour in a message with rows, and that a text with option lines has them in
  grey blocks whatever options the agent passed.
- **The `/lead` skill and its template.**

## The work items

Each changes the docs it touches.

| Work item | What it gives |
| --- | --- |
| AP-306, a message with several questions has buttons for each on Telegram | The buttons from the text, the rows, the taps, Send and Z. A single question gets its letters whatever the agent passed. Checked on a second portal with a stand-in for Telegram; the calls to Telegram were tried on the real bot. |
| AP-307, agents write options as lines, and the Activity page gives each a box | After AP-306. The skill and its template, checked with real sessions that ask, and the dialog on the Activity page for a question asked with no options. |

## Left out

- **A box to type in on Telegram:** a typed message answers already.
- **Options in small letters,** such as `a.`: the skill says capital letters, and such
  a line gets no button, as today.
- **Choosing on the Activity page with the ⭐ options chosen at first.** The dialog
  stays as it is: nothing is chosen until a click.
- **A button for an option line above the first numbered question,** in a message
  with rows. On the Activity page a click on such a line answers at once.
- **Taking the choices over to a message sent again.** A question sent again after
  the switch was turned off and on arrives with the ⭐ options chosen.

## The rules in full

### A message with several questions has buttons for each on Telegram (AP-306)

Settled on 2026-12-12. The sender of AP-117 sends a question's message and changes it
once the question is settled, and the reader of AP-118 takes a tap: both stay, and
only what follows changes. The words of [part 11](telegram-questions.md) on the
buttons and on a tap hold where nothing here says otherwise.

**The text is read** as `questionDialogScript` in `src/pages/question-dialog-script.ts`
reads it, with `linesOf` and `questionNumbersOf`:

- **An option line** matches `^\s*([A-Z])\.\s`, and a numbered line
  `^\s*([0-9]+)\.\s`, as the page's script has them.
- **An option line belongs to the numbered line last seen above it,** by that line's
  number as written, or to none.
- **The numbered questions** are the numbers of the option lines other than `Z` that
  belong to one, each once, in the order of the numbers as numbers. Two that are the
  same as numbers, such as `1` and `01`, stay in the order of the text.
- **A numbered question's options** are the letters of the option lines other than `Z`
  that belong to its number, each once, in the order of the text.
- **A letter that stands on two lines** of one question, or of the one row, is one
  option. It holds ⭐ when any of its lines does.
- **The whole text is read,** as recorded, also when the message shows it cut to 3,500
  characters. A row can then stand for a question that the message does not show: its
  last line says that the terminal has the rest.

**Which buttons a question has,** by the first of these that holds:

1. **Rows:** the text has 2 to 8 numbered questions, each with at most 8 options.
2. **One row from the text:** the text has one numbered question or none, and its
   option lines have 1 to 8 letters. A button for each letter, in the order of the
   text, `Z` among them where it stands.
3. **One row as passed:** every other text. A button for each option the agent
   passed, as today. A question asked with no options has no buttons, and no
   `reply_markup`.

So a text with more than 8 numbered questions, with more than 8 options under one, or
with one question of more than 8 letters has the buttons the agent passed. The options
the agent passed are read for 3 alone.

**The rows:**

- **A row for each numbered question,** in their order, with a button for each of its
  options, in their order. Its `text` is the number and the letter, `1A`. A chosen
  one's `text` is `✓ 1A`, and its `style` is `success`.
- **Chosen at first** is, for each numbered question, the first of its options whose
  line holds ⭐. A question with no such line has none chosen.
- **The last row** holds the button `Z`, when the text has an option line `Z`, and
  then Send. `Z` has no `style`.
- **Send's `text`** is `Send` and the chosen options, in the order of the questions,
  joined with a comma and a space: `Send 1A, 2B, 3A`. With a question that has none
  chosen it names the others, `Send 1A, 3A`, and with none chosen at all it is `Send`.
  Its `style` is `primary` when every question has a choice, and it has none otherwise.

**One row from the text:** the button's `text` is the letter. The green is as today:
each letter with a line that holds ⭐, and `Z` when no option line holds ⭐.

**What a button carries,** its `callback_data`:

| Button | It carries | Such as |
| --- | --- | --- |
| One row as passed | `q:<key>:<number>:<place>`, as today | `q:AP:4:1` |
| One row from the text, and `Z` of the rows | `o:<key>:<number>:<letter>` | `o:AP:4:B` |
| An option of the rows | `c:<key>:<number>:<choices>` | `c:AP:4:ABA` |
| Send | `s:<key>:<number>:<choices>` | `s:AP:4:ABA` |

- **`<choices>`** has one character for each numbered question, in their order: the
  letter chosen, or `-` for none. An option's button carries the choices as they stand
  with its own letter in its question's place. Send carries them as they stand.
- **A new mark for each new meaning,** so that a button of a message sent before this
  was built, which carries `q:`, still answers with the option the agent passed.
- **The longest** is 2 + 10 + 1 + 9 + 1 + 8 = 31 bytes, within Telegram's 64.

**A tap is read** with these, and its `data` must pass one:

- `^q:([A-Z][A-Z0-9]{1,9}):([1-9][0-9]{0,8}):([0-7])$`, as today.
- `^o:([A-Z][A-Z0-9]{1,9}):([1-9][0-9]{0,8}):([A-Z])$`.
- `^([cs]):([A-Z][A-Z0-9]{1,9}):([1-9][0-9]{0,8}):([A-Z-]{2,8})$`.

They must not pass `o:AP:4:b`, `o:AP:4:AB`, `c:AP:4:A`, `c:AP:4:ABCDEFGHI`,
`s:AP:04:AB`, `s:ap:4:AB`, `x:AP:4:AB` or `c:AP:4:AB:1`.

**What the bot answers a tap.** `This button answers no question.` is said, as today,
when the data passes none, the project or the question is not known, and also:

- **`q:`** when the place is past the last option the agent passed, as today.
- **`o:`** when the text is of the rows and the letter is not `Z`, when the text is of
  one row as passed, or when no option line of the text has the letter.
- **`c:` and `s:`** when the text is not of the rows, the choices are not as many as
  the numbered questions, or a letter is no option of its question.

Otherwise, in this order, as `TelegramAnswers.give` goes today:

1. **The question is not open:** its last line, as today, and nothing changes.
2. **The project's switch is off:** the line of the switch, as today.
3. **`q:` and `o:`** answer the question with the option or the letter, as a tap does
   today.
4. **`s:` with a question that has no choice** records nothing, and says `Choose an
   option for question 2 first.`, with the number of the first such question.
5. **`s:` otherwise** answers the question with the chosen options as Send reads them,
   `1A, 2B, 3A`, as a tap does today. It is the form the Activity page sends.
6. **`c:`** changes the buttons, as below, and records nothing.

**A tap that changes the buttons, `c:`:**

- **The message** is the one kept for the question in this chat and through this bot,
  `KeptQuestions.findInChat`, when it has a message that was not changed. With none,
  the bot says `This button answers no question.` What Telegram says of the message
  the tap came from is not read.
- **One `editMessageReplyMarkup`** with `chat_id`, `message_id` and `reply_markup`: the
  rows for the choices the tap carries. It makes no sound, and has the 10 seconds of
  AP-105. Its answer's `result` is not read.
- **Then one `answerCallbackQuery`:** with `callback_query_id` alone when the buttons
  were changed, and also when Telegram refused the change with a description that
  starts with `Bad Request: message is not modified`, which a tap on the chosen option
  gets. That refusal is not logged.
- **A change that failed in any other way** is logged as a reply that Telegram did not
  take is logged today, and the tap is answered with `The choice was not marked. Tap it
  again.`
- **Neither call is made again.** What is kept of the question stays as it is: the
  sender still takes the buttons off once the question is settled.
- **The reader handles one update at a time,** so two taps are two changes in the
  order Telegram gave them, and the later one's choices hold.

**The sender:**

- **A question is sent with its buttons by these rules,** and with no `reply_markup`
  when it has none.
- **Every change of a question's message gives the buttons empty** when the question
  has buttons by these rules, and no `reply_markup` when it has none: the change once
  it is settled, and the change at a turn off. A message sent before this was built is
  changed by the same rule.
- **The text has its option lines in grey blocks and its numbered lines in bold when
  it has an option line,** whatever the agent passed. A text with no option line is
  plain, as today.

**Who else reads the options the agent passed:** `GET /projects/{project}/questions`
answers them as passed, and the dialog on the Activity page reads them there. Both stay
as they are: AP-307 has the dialog. Nothing in `src/record/`, `src/api/` or `src/mcp/`
changes.

**Between this and AP-307,** a question asked with no options whose text has option
lines has buttons on Telegram and no box on the Activity page.

**What it costs:** a tap reads the project's questions once, as today, and the
question's text is read from that answer. A tap on an option is two calls to Telegram.

**Two at once:**

- **An answer at the terminal or on the page while options are chosen** settles the
  question. The next tap gets its last line, and the sender takes the buttons off.
- **Two taps on Send:** the first is recorded, and the second gets the last line, as
  two taps do today.
- **A restart of the portal between two taps** loses nothing: the buttons carry the
  choices.

**Two narrow cases stay:**

- **A settled message can show buttons again.** The reader reads the question as
  open and changes the buttons, the question is settled meanwhile, and Telegram takes
  the sender's change first. The sender does not change that message again. A tap on
  those buttons gets the question's last line, so nothing wrong is recorded.
- **A tap on an older message of a question changes the newest one's buttons.** It
  takes a turn off whose change Telegram refused, which leaves the older message its
  buttons, and a turn on, which sends the question again.

### Agents write options as lines, and the Activity page gives each a box (AP-307)

Settled on 2026-12-12. Nothing is recorded differently, and no address changes.

- **The `/lead` skill and its template,** under "Asking the human", in place of the
  three sentences on passing the letters and the one option `Z`: `The portal makes the
  buttons from the text: write each numbered question on a line that starts with its
  number and a full stop, and each option on a line of its own that starts with its
  capital letter, a full stop and a space, such as `B. Put the folder first`. A mark
  for the option you prefer, such as ⭐, comes after the letter: `A. ⭐ Keep the
  folder`. Pass `options` only for a question whose options are not such lines.` A line
  such as `⭐ B. Put the folder first` is no option line, and gets no box and no button.
- **The tool `ask`, its description's first sentence:** `Give the portal a copy of a
  question for the human: it is recorded, and it reaches the human on Telegram while
  Telegram is on, with a button for each option line of its text.` The rest stays.
- **The tool's `options`:** `Its option labels, such as "Yes" and "No", only when its
  options are not lines of the text that start with a capital letter and a full stop`.
- **The dialog on the Activity page** gives a box to each option line of a question's
  text, whatever options the question was asked with. A question whose text has no
  option line has no box, as before. The page's data for the dialog no longer says
  whether a question was asked with options.
- **A repository set up before** keeps its older skill until it is set up again. Its
  agents pass the letters or the one option `Z`, and get the same buttons.
