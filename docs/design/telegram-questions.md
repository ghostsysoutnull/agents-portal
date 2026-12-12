# Questions and answers on Telegram

Design part 11. Agreed on 2026-12-06. It is step 2 of Telegram: the [scope](../scope/scope.md),
"Telegram", "Questions", says what it is, and this doc says how it works. Step 1,
[connecting, the switch and the messages](telegram.md), is built. The menu is step 3
and is not designed yet.

Built on 2026-12-07: asking, waiting, the question on Telegram, which doings close a
question and the question always at the terminal, with AP-115, AP-116, AP-117, AP-133
and AP-146, and answering on Telegram, with AP-118. AP-164 and AP-165 changed asking with
the switch off and what a turn of the switch does: [part 13](telegram-page.md) says how.
AP-306 changed the buttons, which are read from the question's text, with a row for each
of several questions: [part 25](telegram-question-buttons.md) says how.
The pages are not built yet.

A reviewer checked this doc on the day it was agreed, and its 11 faults are corrected
here. Five things came from that review and were agreed on the same day: a session that
waits stays alive, the script and its permission in each repository, when a question is
closed, the one button "Z" for a message with several questions, and `connect` with a
connection in place. The exact rules of each work item are written into this doc when the work item is
built, as in part 10.

## What is new for the portal

- **The portal reads from Telegram.** Until now it only sent.
- **The portal holds a request open for an agent,** until a question is answered.
- **Two tools for agents:** `ask` and `answered`.
- **Two kinds of event:** a question asked, and a question answered.
- **A session that waits for an answer stays alive on the portal.** Until now a session
  that was silent for 30 minutes was found dead, also while it waited for you.
- **No message goes from one Claude session to another,** and nothing of Claude Code
  is used but what every session has: a command run in the background.

## A question, from asking to its answer

1. **The agent calls `ask`** with its question's text. Until AP-307 it passed the
   options when the question had lettered ones; since then it passes options only when
   they are not lines of the text. The portal records the question and answers with its
   number.
2. **It starts the waiting command in the background,** with that number.
3. **It writes its question in full at the terminal, as plain text, as today,** as the
   last message of its turn, and ends its turn. The session now waits at the terminal,
   as today. Since AP-146 this comes last, so that the question is the last thing at
   the terminal whatever came before; before, it came first, and an agent skipped it.
4. **The portal sends the question to your chat,** with a sound.
5. **You answer in one of the two places:**
   - **On Telegram:** the portal records the answer, the waiting command prints it and
     ends, and Claude Code starts a new turn of the session with it, as it does when
     any background command ends. The agent writes the answer at the terminal and goes
     on.
   - **At the terminal:** the agent stops the waiting command and calls `answered`
     with what you typed. The portal records it, and the message on Telegram says so.
6. **You answer in neither:** the session waits, as today. Nothing is decided for you
   and no time limit runs.

## The tools

- **`ask`** takes the session, the question's text, and up to 8 options, each a short
  label such as "A" or "Z". It answers with the question's number. Since AP-307 the
  options are passed only when they are not lines of the text, such as "Yes" and "No".
- **`ask` records the question whatever the switch says,** and with or without a
  connection, since AP-164: [part 13](telegram-page.md), "Every question is recorded
  (AP-164)". The switch decides only whether the question goes to Telegram. Its answer
  starts with `Recorded question N.` for every question recorded, so an agent calls
  `ask` for every question and needs to know nothing of the switch. Until AP-164, with
  the switch off or the portal not connected, `ask` recorded nothing and said so in one
  line.
- **The work item of a question** is the one its session holds when it asks, or none.
- **A session has one open question.** When it asks again, the question before is
  closed. Since AP-164 every ask records, so every ask closes the one before.
- **`answered`** takes the session, the question's number and the answer you typed at
  the terminal.
- **The answer that reaches the portal first holds.** `answered` for a question that
  was answered on Telegram a moment before changes nothing, and tells the agent the
  answer that holds. The agent then tells you, and asks again if the two differ.
- **Only a session's main agent asks.** A sub-agent has no terminal to ask at.

## The options, and a message with several questions

- **The buttons are read from the question's text,** since AP-306.
  [Part 25](telegram-question-buttons.md) has it.
- **One question with lettered options:** each option line of the text is a button.
- **Several numbered questions in one message,** as this project's agents ask them: a
  row of buttons for each and a button Send, with Z when the text has an option Z. The
  answer is such as `1A, 2B`.
- **The options the agent gave are the buttons** when the text has no option line, or
  more than 8 numbered questions or 8 options in a row.
- **The `/lead` skill says how the lines are written,** since AP-307, and to pass
  options only for a question whose options are not such lines.
- **Until AP-306** the agent gave a question's letters as the options, and each was a
  button. For several numbered questions it gave the one option "Z" when the message
  ended with an option Z, and the rest was typed: 106 of this build's first 333
  questions had that one button.

## The waiting command

- **It is one small script,** which setting up a repository puts beside the `/lead`
  skill. It takes the question's number and nothing else, and checks that it is a
  number. It asks the portal's waiting address, which the portal holds open.
- **When the question is closed it prints one line and ends:** the question's number
  and first words, and then `Answered on Telegram: B`, or why it was closed. Since
  AP-116 the answer comes on the lines after the first, whole: "The answer wakes the
  session that asked (AP-116)" has the words.
- **It is the session's sign of life.** The portal ends the held request every 20
  minutes, and the script asks again. Each time it asks, the portal records that the
  session is alive. So a session that waits for you for hours is not found dead, its
  claim goes on, and the wait counts as waiting on a human, as the scope says.
- **When the portal restarts,** the script tries again every 5 seconds until the portal
  is back, and waits on.
- **No permission prompt may wait at the terminal while you are away.** Setting up a
  repository allows this one script in the repository's Claude Code settings. Until
  now setting up wrote no settings. A repository that was set up before is set up
  again. The script can do nothing but ask the portal about a question, whatever it is
  given.
- **What it prints is your answer to that question, and no more.** The `/lead` skill
  says so: the agent goes on as if you had typed it. It never stands for a permission
  that Claude Code asks for, and it never answers another question.
- **If the script ends in any other way,** the agent starts it again. Claude Code can
  stop a background command by itself: when the session is closed, and on Linux when
  memory is short and the session has been idle for 30 minutes. If it is stopped and
  the session is not woken, the session is found dead 30 minutes later, its question
  is closed, and the message on Telegram says so. The answer is then given at the
  terminal.

## On Telegram

- **The message:**

  ```
  AP · session 21 asks, on AP-107 (What happens in a project reaches your Telegram chat)

  Which of the two do I build first?
  A. The switch
  B. The messages
  ```

  with one button for each option, below it. Since AP-306 a message with several
  numbered questions has a row of buttons for each question, with Send and Z:
  [part 25](telegram-question-buttons.md). The line "on ..." is left out when the
  session holds no work item. A text of more than 3,500 characters is cut, and its
  last line says that the terminal has the rest.
- **A tap on a button** answers with the button's label. The portal tells Telegram that
  it took the tap, so that the phone stops showing it as loading. Since AP-306, in a
  message with several numbered questions, a tap on an option marks it as chosen, and
  a tap on Send answers with the options chosen.
- **A typed message** answers too:
  - **A reply to a question's message** answers that question.
  - **A message that is no reply** answers the open question when exactly one is open.
    With several open, the bot says to reply to the one you answer. With none open, it
    says that no question is open.
  - **A message that starts with "/"** is no answer. It is for the menu, step 3.
  - **An answer has at most 2,000 characters.** A longer one is refused with one line.
- **After an answer on Telegram** the message loses its buttons and gains a last line,
  such as `Answered on Telegram: B`.
- **After an answer at the terminal** it loses its buttons and gains `Answered at the
  terminal.` A question closed for another reason says why, such as `Closed: session 21
  handed off.`
- **A tap or a reply for a closed question** changes nothing, and the bot says what
  closed it.
- **Only your connected chat and account are heard.** Anything else that writes to the
  bot is ignored and gets no answer.
- **A question that could not be sent** is tried again every 5 seconds while it is
  open, however old it is. Since AP-117: one that Telegram did not reach, or refused
  with 429; one refused otherwise is logged and not tried again.
- **Three more calls to Telegram,** beside the three of step 1: reading what was
  written to the bot, answering a tap, and changing a message.

## Reading from Telegram

- **One call is held open,** for up to 50 seconds at a time, one after another. It
  runs only while the portal is connected and at least one project's switch is on.
  With every switch off the portal reads nothing from Telegram.
- **Nothing is handled twice.** The portal keeps the number of the last thing it
  handled, in a file of its own beside the record,
  `~/.local/share/agents-portal/portal.telegram-read.json`,
  since AP-118. After a restart, what it handled before is dropped without a word.
- **Telegram keeps what was not read for 24 hours.** A tap or a reply made while the
  portal was down for longer is lost, and the question stays open.
- **Telegram allows one reader for a bot.** So `connect`, which reads too, changes:
  with a connection in place it no longer offers to replace it. It says to run
  `disconnect` first. After `disconnect` the portal's last call can stay open for up
  to 50 seconds; since AP-118 `connect` does not wait for it: its first call ends the
  portal's at once, as the AP-118 block says.
- **Another program that reads the same bot** makes Telegram refuse the portal's call.
  The portal logs that once and tries again every 5 seconds.

## When a question is closed

A question is open from `ask` until the first of these:

- **It is answered,** on Telegram or with `answered`.
- **Its session asks again or hands off.** Since AP-133, nothing else the session does
  closes it: an answer given at the terminal reaches the portal through `answered`, as
  the /lead skill says since AP-116. So an agent woken by a sub-agent while it waits can
  record what the sub-agent found, and your answer still reaches it. Until AP-133,
  anything the session added but a sign of life, a measure, a report or git closed it
  as `went-on`.
- **Its session is found dead.** A session that waits is not: its script keeps it
  alive. A session that was closed is, 30 minutes after its script stopped.

A turn of the switch closes no question, since AP-165: [part 13](telegram-page.md), "A
turn of the switch keeps the questions that wait (AP-165)". At a turn off the message
on Telegram loses its buttons and says to answer at the terminal, the question stays
open, and the script waits on. At a turn on the question is sent again. Until AP-165 a
turn off closed every open question of the project.

Closing has no event of its own. It is worked out from the events, as a dead session
is. A question that is closed stays closed: a session that comes back asks again.

## What is recorded

- **`question-asked`:** the question's number, its session, its work item when there is
  one, its text and its options. Questions are numbered within a project, from 1.
- **`question-answered`:** the number, the answer, and where it was given: `telegram`
  or `terminal`.
- **The time between the two counts as waiting on a human,** as the scope says. It is
  inside the session's claim, which goes on while the session waits. Showing that time
  apart stays in "Later".
- **Telegram's own number of a message,** which the portal needs to change the message
  and to match a reply, is kept outside the record, with what was sent. Without it a
  button still works, since it carries the project and the question's number.
- **With the switch on or off,** since AP-164, as the scope says since 2026-12-07.

## The API and the pages

- **Four addresses:** ask, answer, the questions of a project, and the waiting address.
  [The API](api-and-mcp.md) gains them when they are built.
- **The Activity answer gains the open questions.**
- **The Activity page** has a section "Questions waiting for you": each open question
  with its session, its work item, its first words and how long it has waited.
- **The feed** has a line for a question asked and one for a question answered, with
  where. These two are not sent to Telegram as lines: the question itself is.
- **The Item page** shows the work item's questions with their answers.

## What it costs

- **The agents:** one tool call and one background command for each question, and one
  more call when you answer at the terminal.
- **The portal:** one call held open to Telegram, one request held open for each open
  question, and one event every 20 minutes for each session that waits.
- **A repository:** one script and one line of settings.
- **No new dependency.**

## The work items

In a slice of their own, slice 16, "You answer an agent's question from Telegram", in
this order: AP-115 to AP-119.
Each changes the docs it touches.

1. **AP-115, a question is asked, answered and closed on the portal:** the two events, when a
   question is closed, the addresses and the two tools. No Telegram yet.
2. **AP-116, the answer wakes the session that asked:** the waiting address, the script, the
   sign of life, the `/lead` skill, and the script and its permission in setting up a
   repository. Checked with a real session that waits for more than 30 minutes, with
   the answer given through the API.
3. **AP-117, the question reaches your Telegram chat:** the message with its buttons, its
   changes when the question is answered at the terminal or closed, and sending again
   what could not be sent.
4. **AP-118, a tap or a reply on Telegram answers the question:** reading from Telegram,
   nothing handled twice, taps, replies, what the bot says, and `connect` with a
   connection in place.
5. **AP-119, the pages show the questions:** the Activity page's section, the feed's two lines
   and the Item page.

## Left out

- **Claude Code's own permission prompts.** The scope has them under "Later".
- **Answering on the Activity page.** Left out until 2026-12-08: since then a click on
  an option answers there, as [the Telegram page, and every question
  recorded](telegram-page.md), "The Activity page", says.
- **Pictures, voice and files** sent to the bot. They are ignored.
- **A time limit on a question.**

## The rules in full

Each block below is as it was written when its work item was built. AP-164, every
question an agent asks is recorded, with Telegram on or off, changed these of their
lines on 2026-12-07: [part 13](telegram-page.md), "Every question is recorded (AP-164)",
has the rules that hold.

- **In the block of AP-115:** `question-asked` is added with the switch off and with no
  connection too, the address of asking answers `{ question }`, and its outcomes for
  the switch off and for no connection are gone, with the tool's two lines for them.
- **In the blocks of AP-116 and AP-146:** the `/lead` skill's sentence no longer names
  Telegram off and not connected, and the tool's two lines for them are gone.
- **In the block of AP-118:** a typed message that is no reply counts only the open
  questions of projects whose switch is on, and was turned on no later than the second
  the message was written.

AP-165, a turn of the Telegram switch keeps the questions that wait, changed these on
the same day: [part 13](telegram-page.md), "A turn of the switch keeps the questions
that wait (AP-165)".

- **In the blocks of AP-115 and AP-133:** a turn off closes no question, and
  `switched-off` is no reason any more, in the record, the answers, the waiting script
  and the tool `answered`.
- **In the block of AP-116:** the script has no line for `Telegram was turned off`, and
  the `/lead` skill asks again only for `was found dead`.
- **In the block of AP-117:** the sender follows the table of part 13: a message of an
  open question is changed at a turn off, and the question is sent again at a turn on.
- **In the block of AP-118:** a tap or a reply for an open question of a project whose
  switch is off answers nothing.

### A question is asked, answered and closed on the portal (AP-115)

Settled on 2026-12-06. Nothing here reaches Telegram, and no page changes: AP-117 sends
the question, AP-118 reads the answer from Telegram, and AP-119 shows the questions. The
waiting address and the script are AP-116's.

**In the record**

- **Two new kinds of event.** `question-asked` has `question`, the number; `item`, the
  work item its session held when it asked, left out when it held none; `text`; and
  `options`, a list of labels, empty when there are none. `question-answered` has
  `question`, `answer`, the text as given, and `where`, `terminal` or `telegram`. The
  actor of `question-asked`, and of an answer at the terminal, is the session that
  asked. The actor of an answer on Telegram, which AP-118 records, is the API: it is
  the human's, not the session's, so it is no sign of life of the session, and a
  session whose script stopped is still found dead 30 minutes after its last sign of
  life. The record has one way to answer for each place: at the terminal it names the
  session, on Telegram it names none.
- **Questions are numbered within a project, from 1,** in the order they were asked:
  the count of the project's `question-asked` plus one. Another project counts its own.
- **A question is no part of its work item's history,** as `commit-recorded` and
  `order-set` are not, though `question-asked` names it. The Item page's history stays
  as it is; AP-119 gives the questions a place of their own.
- **The feed has no entry for either kind.** AP-119 adds them. No other reader of the
  record counts them, but as below: both are signs of life of their session, as every
  event of a session is but `tool-call-measured`.
- **`question-asked` is added only while the project's switch is on and the portal is
  connected,** and `question-answered` only for a question that is open.
- **A question's text is the text the agent writes at the terminal,** as it asks there. It
  is not held to the shape of the texts of [the texts](texts.md): it is a question to
  the human, not a text of the record.

**What the record checks, in this order,** when a question is asked: the project is
known, else `UnknownProjectError`; the session is known, else `UnknownSessionError`;
the session has not ended, else `SessionEndedError`; then what a question fits, below;
then the switch and the connection. At the address the sign of life has made the first
three checks already.

**What a question fits.** Each is checked by the record, in this order, and refused with
400 and its line, `QuestionDoesNotFitError`, after the sign of life. A character is one
of JavaScript's, a UTF-16 code unit, as the handoff's limit counts them: an emoji is
two. A length and a limit in a line are written with a comma between the thousands, as
`toLocaleString("en-US")` writes them: `10,001`, `2,001`, `9`. Where several options do
not fit, the first in the order given is the one quoted.

1. **The text has a character that is not white space,** and at most 10,000
   characters. `The question's text is empty: write the question.` and `The question's
   text is 10,001 characters long and the limit is 10,000: shorten it.`, with its
   length.
2. **At most 8 options.** `A question has at most 8 options, and this one has 9.`
3. **Each option is 1 to 10 characters, with no `\n` and no `\r`, as a finding's name,
   and with a character that is not white space.** `An option is 1 to 10 characters on one line, and "<option>" is not.` The
   option is quoted as given.
4. **No two options are the same text.** `The option "A" is given twice.`, with the
   option of the first repeat, read in the order given: for "B", "A", "A", "B" it is
   "A", whose second time comes before "B"'s. The same
   means the exact text: "A" and "a" differ, and so do "A" and "A ".

The text and the options are kept as given: nothing is trimmed.

**When a question is closed.** A question is open from its `question-asked` until the
first of these, read in the order of the events:

- **`answered`:** a `question-answered` for it.
- **`asked-again`:** its session's next `question-asked`.
- **`handed-off`:** its session's `handoff-recorded`.
- **`switched-off`:** a `telegram-switched` with `on` false in its project, by anyone,
  the session itself included.
- **`found-dead`:** its session is found dead, at its last sign of life plus the
  silence limit, as the sessions are. It is checked before each event, at the event's
  time, and at the time of the read: a death at the very time of an event comes first.

**No other event closes it,** since AP-133: a claim, a finish, a finding, a note or a
defect filed by its session leaves it open, as does a sign of life, a measure, a report
or git.

A question closed for one reason stays closed. A session that comes back after it was
found dead does not open it again. Closing adds no event.

**A question, as the record answers it:** `number`, `session`, `item` when there is
one, `text`, `options`, `askedAt`, and `state`: `open`, `answered` or `closed`.

- **Answered** adds `answer`, `where` and `answeredAt`.
- **Closed** adds `closedBecause`, one of the four words above other than `answered`,
  and `closedAt`: the time of the event that closed it, or for `found-dead` the time
  the session was found dead.

**The addresses**

`POST /projects/{project}/questions`, to ask.

- **It takes** `session`, needed, a whole number from 1; `text`, a string, needed; and
  `options`, a list of strings, which may be left out and then is empty. A body that
  does not fit those types is refused with 400 before the sign of life, as at every
  address. A field it does not know is ignored.
- **In this order:**
  1. The sign of life, with its refusals: a project or a session that is not known,
     404, and a session that has ended, 409. A session taken for dead comes back with
     the call.
  2. What a question fits, as above: 400.
  3. **The switch off:** 200 with `recorded` false and `because` `off`. Nothing but
     the sign of life is recorded.
  4. **No connection:** 200 with `recorded` false and `because` `not-connected`. The
     connection's file is read anew, as the switch's address reads it. A file that is
     not there, a file that cannot be read, and a portal put together with no Telegram
     are alike. Nothing but the sign of life is recorded. A question of the session
     that is open stays open: no `question-asked` was added to close it.
  5. **Recorded:** one `question-asked`, with the work item the session holds now,
     after the sign of life, which may have given a session that came back its claim
     back. 200 with `recorded` true and `question`, as the record answers it.

`POST /projects/{project}/questions/{number}/answer`, to give the answer typed at the
terminal.

- **It takes** `session`, needed, and `answer`, a string, needed. Types as above.
- **In this order:**
  1. The sign of life, as above.
  2. **A question the project does not have** is refused with 404, `UnknownQuestionError`:
     `Project AP has no question 7: the questions are listed at
     /api/projects/AP/questions.` A number that is not a whole number from 1, such as
     `abc`, `0`, `01` or `1.5`, is one the project does not have, and the line quotes
     it as given, as the finding's address does.
  3. **A question another session asked** is refused with 409,
     `QuestionOfAnotherSessionError`: `Question 7 was asked by session 21: only session
     21 gives its answer.`
  4. **What an answer fits:** a character that is not white space, `The answer is
     empty: write the answer the human gave.`, and at most 2,000 characters, `The
     answer is 2,001 characters long and the limit is 2,000: shorten it.`, with its
     length. 400 each, `QuestionDoesNotFitError`. It is kept as given.
  5. **A question that is not open:** 200 with `recorded` false and `question`, which
     says what holds: the answer given first, or why it was closed. Nothing but the
     sign of life is recorded. The same answer again is no exception.
  6. **Recorded:** one `question-answered`, with `where` `terminal`. 200 with
     `recorded` true and `question`.
- **The switch is not read here.** A question that is open can be answered: turning it
  off would have closed it. A question closed by a turn off answers `recorded` false,
  with `closedBecause` `switched-off`.
- **An answer on Telegram fits the same:** not empty and at most 2,000 characters,
  with the same lines. It names no session, so the session's checks are left out.
- **The record checks the same, in the same order:** the project, the session known and
  not ended, the question, the session that asked, the answer's fit, then whether it is
  open.

`GET /projects/{project}/questions`: `questions`, every question of the project, in the
order of their numbers. With `session` in the query it is that session's sign of life,
as at the other reads. A project that is not known is 404.

**The tools**

- **`ask`** takes `session`, `text` and `options`, which may be left out. Its
  description: `Give the portal the question you have just written at the terminal,
  with its options when it has lettered ones, so that it reaches the human on
  Telegram.` It answers, word for word:
  - recorded: `Recorded question 4.`
  - off: `Telegram is off for AP: ask at the terminal alone.`
  - not connected: `The portal is not connected to Telegram: ask at the terminal alone.`
  Since AP-146, the description, the `text` field and the three answers say also to
  write the question in full at the terminal: the AP-146 block has their words.
- **`answered`** takes `session`, `question`, a whole number from 1, and `answer`. A
  `question` that is not a whole number from 1 is refused by the tool's own schema,
  before any call of the API, so nothing is recorded, not even a sign of life. Its
  description: `Record the answer the human typed at the terminal to a question you gave
  the portal with ask.` It answers:
  - recorded: `Recorded the answer to question 4.`
  - answered before: `Question 4 was answered on Telegram already. Tell the human, and
    ask again if the two differ. The answer that holds:`, then a line break, then the
    answer whole, as given, with nothing added after it. With `at the terminal` in
    place of `on Telegram` when it was given there.
  - closed: `Question 4 was closed when session 21 asked again.`, `... when session 21
    handed off.`, `... when Telegram was turned off for AP.` and `... when session 21
    was found dead.`
    The line for a handoff is never reached: a session that handed off has ended, and
    its call is refused before. It stays, for the same reason is shown on Telegram.
- **A session that came back** has the came-back line first, as with every tool.
- **A refusal** is the address's line, as for every tool. The text of the tools'
  descriptions of fields is the developer's, short, as for the other tools.
- **The tools are 11 in the design, and 10 are built:** these two join the nine of
  [the API](api-and-mcp.md), of which `manage` is not built. Since AP-25, built on
  2026-12-07, `manage` is, and all 11 are built. They are listed after
  `look_up` and before `handoff`, as the API's table has them, and `retrospective`,
  of AP-123, stays last.

**Who calls what, and what is left as it was.** The `/lead` skill and its template do
not name `ask` and `answered` yet, and their line that lists the portal's tools stays
two short until then: AP-116 writes how an agent asks, with the waiting command, and
since AP-116 both name them. The
search finds no question: it reads the work items, the notes and the handoffs. The
time a session waits on a question is no figure yet. The Activity answer is as it was: AP-119 adds the open questions.

**The cases the tests have**

The record, in `test/record/questions.test.ts`, written before the code, with the switch
turned through the record and the connection given as true or false:

- Asked with the switch on and connected: one `question-asked` with every detail, and
  the question open with number 1. The work item is the one the session holds at that
  moment, and is left out when it holds none; no options is an empty list.
- Off, a project never turned on, and not connected: nothing added, the answer says
  which; off and not connected at once says off. An ask with no connection leaves the
  session's open question open.
- Numbers: 1, 2, 3 across two sessions; another project starts at 1 again; a project
  with no question has an empty list.
- What a question fits: each line, at its limit and one over: 10,000 and 10,001
  characters, 5,000 and 5,001 emoji, 8 and 9 options, an option of 10 and of 11
  characters, of 5 and of 6 emoji, an empty option, one of spaces, one with `\n`, one
  with `\r`, two the same, "A" and "a", two bad options with the first quoted. The
  checks in their order. A question that does not fit is refused with the switch off
  too. Nothing added after each refusal.
- Text and options kept as given, spaces and all.
- Who may ask: an ended session, an unknown session and an unknown project, each
  refused with nothing added; a number the project does not have, refused when read
  and when answered.
- Answered at the terminal: `question-answered` with `terminal` and the session as its
  actor, and the question answered with its time. On Telegram: `telegram`, and the API
  as its actor.
- Answered twice: the second records nothing, and the question keeps the first, the
  same answer again included.
- The answer's fit: empty, of spaces, 2,000 and 2,001 characters, kept as given.
- The answer's refusals in order: another session's empty answer is refused for the
  session, not for the answer; a bad answer to a question that is not open is refused
  for the answer.
- Closed by each of the four reasons, `asked-again`, `handed-off`, `switched-off` and
  `found-dead`, with `closedAt`. Since AP-133, not closed by a claim, a finish, a
  finding, a note and a defect filed.
- Not closed by each of the nine kinds that go on by themselves, nor by another session's
  doings, an API caller's or a sign of life, nor by a turn off in another project; a
  turn back on does not open it again; an answered question stays answered whatever
  comes after; an earlier reason wins over a later one.
- Found dead: at the limit less one nanosecond still open; read 10 minutes after the
  limit, closed with `closedAt` the time it was found dead; the time counts from the
  last sign of life after the question; a death and an event at one moment, the death
  first; a session that comes back leaves it closed and its answer records nothing.
- A question closed by a turn off, then answered: `recorded` false, `switched-off`.
- An answer on Telegram is no sign of life of the session: it is found dead 30 minutes
  after its last one, though the answer came later.
- Two questions open, of two sessions: a turn off closes both.
- The question is not in its work item's history, the feed has no entry for it, and
  asking and answering at the terminal are signs of life.

The addresses and the tools, written by the developer, on a real portal answer:

- Each refusal with its status and line, in the order above, and nothing but the sign
  of life recorded after each, and nothing at all after a 400 of the body's types.
- A field an address does not know is ignored.
- `recorded` false for off, and for each reading of not connected: no file, a file that
  cannot be read, and a portal put together with no Telegram; `recorded` true with the
  stand-in connection of the switch's tests.
- A session taken for dead asks: it comes back, regains its work item, and the question
  has that work item.
- The answer's address: a 404 for `abc`, `0`, `01` and `1.5`, each quoted as given.
- `GET .../questions`: in order, with each state; an unknown project is 404; `session`
  in the query is its sign of life.
- Each line of the two tools, word for word; each tool's answer for a session that came
  back starts with the came-back line; `answered` with `question` 0 is refused by its
  schema and records nothing.
- The MCP server lists 10 tools in their order: `lead`, `claim`, `finish`, `defect`,
  `finding`, `look_up`, `ask`, `answered`, `handoff`, `retrospective`.

**Older tests that break:** `test/mcp/endpoint.test.ts`, the test that lists the tools,
which compares the exact list of tools.

**Where the code must change:** the kinds of event in `src/record/event.ts`; the record
of questions in `src/record/questions.ts`, with the three errors
`src/record/question-does-not-fit-error.ts`, `src/record/unknown-question-error.ts` and
`src/record/question-of-another-session-error.ts`; the history of a work item in
`src/record/work-items.ts`, which takes every event with an `item`; the signs of life
in `src/record/sign-of-life-showing.ts` only if an answer on Telegram needs it, which it
does not when its actor is the API; the refusals in `src/api/refusals.ts`; the record in
`src/main.ts` and `src/api/portal-record.ts`; the addresses in a new file under
`src/api/`, registered in `src/api/app.ts` and handed the reader of the connection as
the switch's address is; the tools in `src/mcp/` and `src/mcp/mcp-endpoint.ts`.

**The other docs,** changed with this work item: [the records](records.md), the two
kinds of event; [the API](api-and-mcp.md), the two tools, the three addresses, what
each tool takes and what each write takes and answers, and the statuses; [epics and
slices](epics-and-slices.md), which counted the tools; [the texts](texts.md), which says
a question's text is not held to the shapes; `CLAUDE.md`, which counts the tools.

### The answer wakes the session that asked (AP-116)

Settled on 2026-12-06. A reviewer checked it on the same day, before any code, and its
faults are corrected here. The answer is given through the API in the check: Telegram is
AP-117's and AP-118's.

**The waiting address:** `POST /projects/{project}/questions/{number}/wait`

- **It takes** a JSON object, which may be `{}`: it has no field, and a field it does not
  know is ignored. A write whose content type is not JSON is refused with 415, as every
  write; a body that is not JSON, or is JSON but not an object, such as `[]`, with 400.
  Both come before anything else.
- **In this order, after the body:**
  1. **A project that is not known** is refused with 404, as at every address. It comes
     before the number: an unknown project with `abc` is the project's 404.
  2. **A question the project does not have** is refused with 404 and the line of the
     answer's address, the number quoted as given: `abc`, `0`, `01` and `1.5` alike.
  3. **A question that is not open** is answered at once with 200 and `question`, as
     the record answers it. Nothing is recorded.
  4. **A question that is open:** the sign of life of the question's session is
     recorded, as at every address, through the same code. The question is read first
     and the sign of life after, each at the clock's time of its own read. A session
     found dead between the two reads, at the very end of its silence, comes back as at
     any address, and may get its work item back; its question was closed by the death
     and is answered as closed at the first read of the hold. Then the request is held.
- **Who may wait:** any caller. The address names no session, so a caller that waits on
  a question keeps the question's session alive while the question is open. The script
  is the one caller meant, and its session hands it the number. This is accepted.
- **While it holds the request,** the portal reads the question once a second. When it
  is no longer open, the request is answered with 200 and `question`, within about a
  second of the event that closed it.
- **The hold lasts two thirds of the silence limit,** from the moment the request came:
  20 minutes on the real record, so that the next request comes before the session is
  found dead. When it ends with the question still open, the request is answered with
  200 and `question`, whose `state` is `open`. Nothing is recorded when it ends.
- **A caller that hangs up** ends the hold at once: the portal stops reading and
  answers with 200 and `question` as it is, which nobody receives. Nothing is recorded.
  The door logs the call as it logs every write, with its status and its time. Node
  tells the portal at once, through the request's abort signal: tried on 2026-12-06
  with a client that hung up after 1 second. That no read follows a hang-up is a rule
  no test can see; the reviewer of the code checks it.
- **Node's own limit of 5 minutes on a request** does not end a held answer: it is the
  time to receive the request, and the request is received at once. Tried on
  2026-12-06 with the limit at 2 seconds and an answer held 5 seconds.
- **Several requests for one question** are each held and answered alike, and each
  records its own sign of life.
- **The second and the hold run on the process's own timers,** `setTimeout`, as
  `src/telegram/pass-timer.ts` does, not on the portal's clock, which a test stops.
  The question is read at the portal's clock, as every read is.
- **Their lengths are handed to the app when it is put together:** `AppAssembly` gains
  `questionWait`, with `hold` and `second`. One function, `questionWaitFor`, turns a
  silence limit into the hold of two thirds of it and a second of 1 second, and the
  portal's start hands its result for the silence limit of its settings. A test hands
  short lengths of its own. No new setting.
- **What it costs:** one read of the project's events a second, for each question
  waited on. Measured on 2026-12-06 on a copy of the real record, 23,398 events of AP:
  one read of the questions takes 5.5 ms, the middle of ten, and the first 33 ms. So a
  question waited on costs the portal about half of one percent of a core.

**The waiting script:** `.claude/skills/lead/wait-for-answer.py`, beside the `/lead`
skill, from `templates/skills/lead/wait-for-answer.py`; the two are the same file. It is
Python 3 with its own library alone, as the repository script of AP-65 is.

- **It takes one argument, the question's number,** checked with
  `re.fullmatch(r"[1-9][0-9]*", argument, re.ASCII)`: `4` passes, and `0`, `01`, `-1`,
  `+1`, ` 1`, `1` with a line break, a full-width `１` and `abc` do not. Anything else, no
  argument or more than one, prints `Give the question's number, a whole number from 1,
  and nothing else.` and ends with status 2, and nothing is asked.
- **It finds the portal and the project** in `.mcp.json` at the top of the repository,
  three folders above the script, as the repository script does: the `url` of the
  server `agents-portal`, `<address>/mcp/<project>`. A file that is not there, cannot be
  read, is not JSON or has no such `url` prints `.mcp.json at the top of the repository
  has no url of the server agents-portal that ends in /mcp/{project}.` and ends with
  status 1.
- **It asks the waiting address,** `POST`, with the body `{}` and the content type
  `application/json`, through no proxy whatever the environment says, as the repository
  script does. It asks nothing else, whatever it is given.
- **What it does with an answer,** in this order:
  - a status of 200 to 299 that is JSON with `question` and its `state`: when `state` is
    `open` it asks again at once; otherwise it prints and ends, as below;
  - a status of 400 to 499: it prints `The portal refused: <line>` and ends with status
    1. The line is the answer's `refusal` when the answer is JSON and has one, else the
    status and the answer's first 200 characters;
  - anything else, a status of 500 or more, of 100 to 199 or 300 to 399, an answer of
    200 to 299 that is not JSON or has no `question`, or no answer at all: it counts
    as the portal not reached.
- **When the portal is not reached** it waits 5 seconds and asks again, for as long as
  it runs, and prints nothing meanwhile. Its own wait for one answer is 25 minutes in
  all, from the call to the last byte, as the repository script's `Portal.call` limits
  it, not urllib's limit on each wait for data. Past it the call counts as not reached.
  On the real record the hold is 20 minutes, so the portal answers first. With a
  silence limit of 38 minutes or more the hold is longer than 25 minutes, and the
  script asks again: the session still stays alive, since the limit is longer still.
- **For its tests,** two variables of the environment shorten its waits:
  `WAIT_SCRIPT_RETRY_SECONDS` for the 5 seconds and `WAIT_SCRIPT_TIMEOUT_SECONDS` for
  the 25 minutes, each a number of seconds above 0. A value that is not one is ignored.
  The skill does not name them.
- **When the question is no longer open** it prints, then ends with status 0:
  - answered: the line `Question 4, "Which of the two do I build first?", was answered on
    Telegram:` or `... at the terminal:`, then the answer whole, as given, on the lines
    after it;
  - closed: one line, `Question 4, "...", was closed when session 21 asked again.`, and
    the same with `handed off`, `Telegram was turned off for AP` in place of `session 21
    ...` and `was found dead`, as the `answered` tool's lines.
  - The words in quotes are the question's first line that has a character that is not
    white space, with a `\r` at its end taken off, cut to 60 characters as Python counts
    them, code points, with `…` after the 60th when it is longer. The record counts
    UTF-16 units; this is a cut for the eye, and no limit.
- **Where it prints:** the answer and the closed line to its standard output; the lines
  that end with status 1 or 2 to its standard error, a refusal that is not JSON made
  one line, its runs of white space one space. Claude Code shows the agent both. On
  Ctrl-C it ends with nothing printed. It writes UTF-8 whatever the locale.
- **What ends it:** the question no longer open, a refusal, a bad argument or
  `.mcp.json`, and Claude Code, which stops it when the session is closed, and on Linux
  when memory is short and the session has been idle 30 minutes. A session in a
  terminal has no time limit on a command in the background; one run with `claude -p`
  has 30 minutes by default, so a question is not asked there. Read in Claude Code's
  docs on 2026-12-06.
- **That its end starts the session's next turn** is not in Claude Code's docs for a
  session in a terminal. This build's own sessions see it: a command or a sub-agent in
  the background that ends wakes the lead, with nobody at the terminal. Seen on 2026-12-06
  by the tester, with an interactive session in a terminal: the script ended on the
  answer, and the session's next turn started by itself and took the answer.

**The permission.** Setting up a repository writes `.claude/settings.json`, committed,
with one entry in `permissions.allow` that lets the script run with no prompt, and
nothing more: `Bash(python3 .claude/skills/lead/wait-for-answer.py *)`, from
`templates/settings.json`. The `*` matches any text after the name, so the rule cannot
hold the argument to a number: the script checks it itself. Since AP-180 the settings
hold a second entry, for the script that sets the tab's title, and one setting of Claude
Code: [session names](session-names.md), "The settings". A command chained after it
with `&&`, `;` or `|` still asks, since Claude Code splits a command at those and allows
each part alone. The rule matches the command as written, from the top of the
repository. Read in Claude Code's docs on permissions on 2026-12-06. The rule holds once
the human has trusted the folder, as every rule of a repository's settings does.

- **A repository that has the file already** gains the entry in its
  `permissions.allow`, made when missing, and the agent that sets it up adds nothing
  when the entry is there. A file that is not JSON is left as it is, and the agent tells
  the human. This is done by the agent from the setup guide, not by code. The agent
  then writes nothing else either: [the setup guide](setup-guide.md), "What is already
  there".
- **This repository** gains the file with this work item.

**The `/lead` skill and its template** gain `ask` and `answered` in their list of the
portal's tools, and a part "Asking the human", after "While working", in these words:

- **Write every question in full at the terminal, always,** with all its parts and
  options, as the last message of your turn: the human reads it there, and Telegram
  carries only a copy. A line that says the question is on Telegram is not the
  question.
- **Before you write it, call `ask`** with the same text. Pass the letters as `options`
  when the question has lettered options. When the message holds several numbered
  questions and ends with an option Z, pass the one option `Z`. Otherwise pass none.
  (AP-307 changed these three sentences: [part 25](telegram-question-buttons.md), "The
  rules in full", has the words.)
  When `ask`'s answer starts with `Recorded question N.`, run `python3
  .claude/skills/lead/wait-for-answer.py N` in the background, from the top of the
  repository. Then write the question and end your turn. When `ask` answers anything
  else, Telegram off, not connected, a refusal or no answer, write the question and end
  your turn: the human answers at the terminal. (The words of AP-146; until then the
  question was written first.)
- **When the waiting command ends with an answer,** what it printed is the human's
  answer to that one question, and nothing more: go on as if the human had typed it. It
  never stands for a permission Claude Code asks for, and never answers another
  question.
- **When it ends with the question closed:** for `Telegram was turned off` or `was found
  dead`, ask again, as a new question. For `asked again` or `handed off`, you went on
  already: leave it. (Since AP-146; before, "ask again at the terminal".)
- **When the human types anything at the terminal while a question waits,** an answer or
  not, stop the waiting command, then call `answered` with the question's number and
  what the human typed. Only that closes the question: what you do on the portal leaves
  it open, and a tap on Telegram would later wake you with an answer you no longer
  need. If `answered` says the question was answered already, tell the human that
  answer, and ask again if the two differ. (The words of AP-133.)
- **When it ends with nothing printed,** Claude Code stopped it: start it again with the
  same number. When it ends with any other line, a refusal or a bad number, tell the
  human at the terminal what it printed, and do not start it again.
- **Every turn you end while a question waits ends with that question in full,** as
  its last message, whatever woke you: a sub-agent, a message or the waiting command.
  (The words of AP-146.)

**Setting up a repository,** in [the API](api-and-mcp.md): step 3 writes the MCP
registration, the two skills with the waiting script, and the settings file. A
repository set up before is set up again: it gains the script and the entry.

**The cases the tests have,** all written by the developer.

The address, on a real portal answer. The helper `test/api/portal.ts` gains a way to hand
the app a `questionWait` of its own, a hold of a few hundred milliseconds and a second of
a few tens, and the record a silence limit:

- Each refusal, each with nothing recorded: a content type that is not JSON (415), a
  body that is not JSON and one of `[]` (400), an unknown project, an unknown project
  with `abc` (the project's 404), a question the project does not have, `abc`, `0`,
  `01` and `1.5`. A field it does not know is ignored.
- The same number in another project: each project's question alone.
- A question answered, and one closed as `asked-again` and as `found-dead`: answered at
  once, nothing recorded.
- An open question answered while held: answered within a second of the answer, with
  the answer; one `session-seen` of its session, at the time the request came.
- An open question closed while held, by a turn off. Since AP-133, a claim made while
  it is held does not end the hold.
- The hold ends with the question open: `state` `open`, and nothing more recorded.
- Two requests for one question: both answered, two signs of life.
- A session that waits is not found dead: with a silence limit of 3 minutes, the
  stopped clock moved to minutes 2, 4, 6 and 7, and a wait made at minutes 0, 2, 4 and 6,
  the session is alive at minute 7 and its question open. Without the waits it is dead
  at minute 3 and the question closed as `found-dead`.
- `questionWaitFor`: 30 minutes gives a hold of 20 minutes and a second of 1 second; 3
  minutes gives 2 minutes.
- The door's log line of a wait, as for every write.

The script, run as a process against the stand-in portal of `test/templates/`, as the
repository script's tests do. The helpers gain a runner that lays the script three
folders below a `.mcp.json` of the test's own, sets the two variables short, and stops a
script that hangs; and the stand-in records each call's headers.

- Each bad argument above, no argument and two: its line, status 2, no call.
- `.mcp.json` missing, a folder in its place, not JSON, with no such server, with a url
  not ending in `/mcp/{project}`: its line, status 1, no call.
- Answered on Telegram and at the terminal: the line and the answer, a multi-line answer
  whole, status 0. Closed for each of the four reasons: its line.
- A first line longer than 60 characters: cut, with `…`; a text of several lines: the
  first alone; a first line that is empty: the next; a `\r\n` line end.
- Open, then answered: two calls, then the lines.
- Not reached, then reached: a wait of the short retry, then the lines. A status 500, a
  200 that is not JSON and a 200 with no `question`, each then the lines.
- A call that runs past the short timeout: counted as not reached.
- A refusal with a JSON `refusal`, and a 404 that is not JSON: `The portal refused:`
  and its line, status 1.
- A proxy variable set: the call still reaches the stand-in.
- Nothing printed while it waits: its output holds only the last lines.
- The call: the address, `POST`, the body `{}` and the content type `application/json`.

The files:

- `.claude/settings.json` of this repository and `templates/settings.json` are the same,
  with the one entry, and since AP-180 with a second entry and one setting.
- The `/lead` skill and its template are the same file, and so are the two copies of
  the script. Both skills name `ask` and `answered` and the script's command.

**The check on a second portal,** by the tester, with a real Claude Code session in a
folder set up for it, the silence limit at 3 minutes: the session asks, starts the
script in the background and ends its turn; 7 minutes later it is alive and its
question open; the answer is given through the answer's address; the session's next
turn starts by itself and takes the answer. The permission entry lets the script run
with no prompt.

**Older tests that break:** none known. The tests that compare the skills and the
scripts are new.

**Where the code must change:** `src/api/question-addresses.ts`, the address;
`src/api/app.ts` and `src/main.ts`, `questionWait` and `questionWaitFor`;
`test/api/portal.ts` and `test/templates/`, the helpers above; `templates/skills/lead/`,
the script and the skill; `.claude/skills/lead/`, the same copies;
`templates/settings.json` and `.claude/settings.json`, new.

**The other docs,** changed with this work item: [the API](api-and-mcp.md), the address,
what it takes and answers, the signs of life, the skills and their templates, and
setting up a repository; the older lines of this doc on what the script prints and on
the skill.

### The question reaches your Telegram chat (AP-117)

Settled on 2026-12-06. A reviewer checked it on the same day, before any code, and its
faults are corrected here. The question's message and its changes are sent by the sender
of AP-107, in its pass every 5 seconds. A tap on a button answers nothing yet: AP-118
reads from Telegram.

**In each pass, for each project, after its message for what happens**

1. **When the message for what happens was not reached, or refused with 429,** the
   project's questions are not taken in this pass: Telegram is not reached.
2. **The project's questions are read,** `GET /projects/{project}/questions`, inside the
   process, as the Activity answer is, and with no session. A read that fails is the
   project's pass failing, logged as AP-107 logs it.
3. **A project whose switch is off** is passed over for what happens, as before, but
   not for its questions: the changes of step 5 are still made, and nothing new is
   sent. So a question closed by a turn off has its message changed. With no
   connection, the pass ends before any project, as before.
4. **An open question with nothing kept for it in this chat, while the switch is on, is
   sent:** one `sendMessage` to the connection's chat with `chat_id`, `text`, and
   `reply_markup` when it has options, and no `disable_notification`, so that it rings.
   It is sent however old it is.
5. **A question that is not open, kept as sent in this chat and not changed yet, is
   changed:** one `editMessageText` with `chat_id`, `message_id`, the `text` of step 4
   with a blank line and the last line below after it, and, when it has options,
   `reply_markup` as `{"inline_keyboard": []}`, so that the buttons go. Telegram's docs
   do not say what an edit with no `reply_markup` does to the buttons, so it is given
   empty. A question with no options had no buttons, and its edit has no
   `reply_markup`. An edit makes no sound.
6. **Every other question gets no call:** not open and never sent in this chat; open
   and already sent or refused; already changed.
7. **The questions are taken in the order of their numbers.** So a question closed by
   the next one, asked again, is changed before the next one is sent. The first call
   that is not reached, or refused with 429, ends the project's questions for this
   pass: the next pass tries them again.

**What is kept: a file of its own,** beside the record's, as the connection's file and
the feed's are, with `telegram-questions.json` in place of `telegram.json`:
`~/.local/share/agents-portal/portal.telegram-questions.json`. The feed's file and its
rules stay as they were.

- **It holds one JSON object,** with a key for each project, each an object keyed by the
  question's number as text, each entry with `bot`, the connection's `bot` it went
  through, `chat`, the chat it went to, and either `message`, Telegram's `message_id`,
  with `changed` true once its change is made, or `refused` true.
- **An entry kept for another bot or another chat** than the connection's now counts as
  nothing kept, and gets no call: an open question is then sent anew, and a closed one
  is left as it is. A chat alone is not enough: in a private chat, its number is the
  human's, the same for every bot, and each bot numbers its messages from 1.
- **Sent and answered:** `message` is kept. The id is read from the answer's `result`,
  the Message, its `message_id`. An answer with no whole number there counts as
  refused, with no line in the log. In the file, `changed` is written only when true,
  and read as true or false; a `message` that is not a whole number from 1, or a
  question's number that is not, makes the file one that cannot be read as that. A
  `chat` is any whole number: a group's is below 0.
- **Sent and refused, other than 429:** `refused` is kept, and the log has `Telegram
  refused question <n> for <key>: <code> <description>`. It is not sent again: "tried
  again every 5 seconds" in the agreed design means a question not reached, or refused
  with 429.
- **Changed and answered, or refused other than 429:** `changed` becomes true; the entry
  and its `message` stay, for AP-118 to match a reply to its question. A refused change
  is logged as `Telegram refused the change of question <n> for <key>: <code>
  <description>`, which covers Telegram's "message is not modified" too, and is not
  tried again.
- **Not reached, or 429, sent or changed:** nothing changes in what is kept, and the
  next pass tries again.
- **Each call is a try,** for the times of AP-110 and the lines of AP-111, as a message
  for what happens is: not reached, or 429, sets the time since when Telegram is not
  reached and logs `Telegram was not reached for <key>` once; answered or refused takes
  the time away and logs `Telegram is reached again for <key>` when it was not reached
  before. The refusal lines are written by `src/telegram/call-failure-lines.ts`, as
  AP-111 says.
- **The file is written** after any call of the pass that was answered or refused, as
  the feed's is, through a file with `.new` added, then renamed. A write that fails is
  logged once, as `What was sent to Telegram of the questions could not be kept: <the
  file's path>`, and the pass goes on from memory. It is read once, when the sender
  starts. A file that is not there, or cannot be read as that, is taken as nothing kept:
  the open questions are sent again, and the messages of questions closed since are
  left as they are.

**The text**

```
AP · session 21 asks, on AP-107 (What happens in a project reaches your Telegram chat)

Which of the two do I build first?
A. The switch
B. The messages
```

- **The first line:** the project's key, ` · session `, the session's number, ` asks`,
  and, when the question has a work item, `, on `, its id and its title now in round
  brackets. The title is read from `GET /projects/{project}/items/{item}` at the time of
  each call, archived or not, and cut to 100 characters with `…` after the 100th when
  it is longer.
- **Then a blank line, then the question's text as given.** A text of more than 3,500
  characters is cut to its first 3,500, or 3,499 when the 3,500th is the first half of
  a pair, and followed by `…`, a line break, and `The rest of the question is at the
  terminal.` A text of 3,500 is not cut.
- **No `parse_mode`:** the text is sent as it is.
- **The last line of a change,** after a blank line:
  - answered at the terminal: `Answered at the terminal.`
  - answered on Telegram: `Answered on Telegram: ` and the answer's first line that has
    a character that is not white space, with the white space around it taken off, cut
    to 300 characters with `…` after the 300th when it is longer. The 300 count the
    answer alone. AP-118 records such answers; the change is built here.
  - closed: `Closed: session 21 asked again.`, `Closed: session 21 handed off.`,
    `Closed: session 21 was found dead.
    Answer at the terminal.` and `Closed: Telegram was turned off for AP. Answer at the
    terminal.`
- **Every count here is in UTF-16 units,** as Telegram counts and as a text's length is
  in JavaScript, and a cut never splits a pair.
- **The longest text fits Telegram's 4,096:** a first line of at most 10 + 11 + 10 + 10
  + 21 + 2 + 101 + 1 = 166, a blank line, a text of at most 3,500 + 1 + 1 + 44 = 3,546,
  a blank line, and a last line of at most 23 + 301 = 324: 4,040 with the line breaks.

**The buttons**

- **One row, a button for each option,** in the order given, with the option as its
  `text`, and `callback_data` as `q:<key>:<number>:<index>`, the option's place from 0:
  `q:AP:4:1`. The key is ASCII, so that is at most 2 + 10 + 1 + 9 + 1 + 1 = 24 bytes for
  a number below a thousand million, within Telegram's 64. AP-118 reads it.
- **8 buttons in one row** is the most a question can have. Telegram's docs give no
  limit on a row; a keyboard Telegram refuses is a refused question, logged.
- **A question with no options** has no `reply_markup`.
- **AP-306 changed the buttons:** they are read from the question's text, in one row
  or in a row for each numbered question, and carry `o:`, `c:` or `s:` beside `q:`.
  [Part 25](telegram-question-buttons.md), "The rules in full", has them.

**The calls to Telegram:** two new ones in `src/telegram/telegram-api.ts`, a
`sendMessage` with `reply_markup` that reads the answer's `message_id`, for the question
alone, and `editMessageText`, whose answer's `result` is not read. The `sendMessage` of
`connect`, of the switch and of the feed stays as it is. Both have the 10 seconds of
AP-105.

**What it costs:** one more read a pass for each project, of its questions: 5.5 ms on
the real record, as measured for AP-116, every 5 seconds. A title is read only for a
call.

**The cases the tests have,** written by the developer. The helpers of `test/telegram/`
gain: a `message_id` that differs for each call; replies set for each method, or for
each call in turn; a way to read the edits apart from the messages; and a way to answer
a question on Telegram through the record, as `test/api/question-portal.ts` has.

- An open question sent, with its text, its buttons and their `callback_data`, and no
  `disable_notification`; 8 options with places 0 to 7; one with no options has no
  `reply_markup`; one with no work item has no ", on".
- Sent once: the next passes make no call for it.
- Answered at the terminal: changed once, with its last line and an empty keyboard, to
  the `message_id` it was sent as; then no call. With no options: no `reply_markup` in
  the edit. Closed for each of the four reasons: its last line. Answered on Telegram,
  through the record: its last line; an answer longer than 300, one whose first line is
  empty, and one with spaces around it.
- Asked again: question 1 changed, then question 2 sent, in that order, in one pass.
- A message for what happens and a question in one pass: the message first. The
  message not reached: no call for the question in that pass.
- Closed by a turn off: the change is made though the switch is off, and nothing new is
  sent for that project.
- Closed before it was sent: no call at all.
- Not reached, then reached: sent at the next pass; a 429 the same. Two questions, the
  first not reached: no call for the second in that pass. A change not reached, and one
  refused with 429: tried again at the next pass.
- The time since when Telegram is not reached, set by a question's call not reached and
  taken away by one answered, with the two log lines.
- Refused: kept as refused, logged, not sent again; then closed: no call.
- A change refused: logged, kept as changed, not tried again.
- The kept file: written, read back after a restart so that nothing is sent twice; one
  that is not JSON, and one with an entry of the wrong shape: taken as nothing kept.
- The chat changed: an open question sent again to the new chat; a closed one sent to
  the old chat gets no call. The bot changed, the chat the same: the same.
- A text of 3,500 characters: not cut; of 3,501: cut, with its last line; a pair of
  halves at the cut; a cut text that is then changed.
- A title of 101 characters: cut; the title as it is now, after the work item is
  edited; an archived work item's title.
- Two projects, each with a question 1: each its own messages and its own entry.

**The check on a second portal,** by the tester: a connection file of the second portal
written with a chat and a key of its own, and `TELEGRAM_API_URL` at a stand-in of its
own; the switch turned on; a session asks, and the stand-in gets the message with its
buttons; the question is answered at the terminal, and the stand-in gets the change
with no buttons.

**Older tests that break:** none known: no test of `test/telegram/` has a question, and
the feed's file is as it was.

**Where the code must change:** `src/telegram/telegram-api.ts`, the two calls;
`src/telegram/telegram-sender.ts`, the step after a project's message; new files beside
`src/telegram/project-pass.ts` and `src/telegram/sent-file.ts` for a project's
questions in a pass and their file; `src/telegram/call-failure-lines.ts`, the two
refusal lines; `src/telegram/kept-sends.ts` and `src/telegram/sending-log.ts`, if the
tries and the log go through them; `src/main.ts`, the file beside the record; and the
helpers of `test/telegram/`.

**The other docs,** changed with this work item: [Telegram](telegram.md): the calls to
Telegram, which become four, a try, the timer that calls Telegram with the switch off
for a change, what a pass costs, and a project passed over; [the API](api-and-mcp.md),
"What the portal logs", the three new lines; [running the portal](../running/running.md),
what deleting the kept files loses; and the agreed part "On Telegram" of this doc, on
what is tried again.

### Only an answer, a new question, a handoff, a death or a turn off closes a question (AP-133)

Settled on 2026-12-06, with the human: an answer given at the terminal reaches the
portal through `answered`, so the portal need not guess from what the session does that
it has its answer. AP-133 comes before AP-118, so that a tap on Telegram is not refused
as closed because the agent recorded a sub-agent's findings while it waited.

**The rule.** A question is open from its `question-asked` until the first of:
`answered`, `asked-again`, `handed-off`, `switched-off` and `found-dead`, as the AP-115
block says them. `went-on` is gone: no event of the session but its next
`question-asked` and its `handoff-recorded` closes its question.

- **`closedBecause` is one of four words:** `asked-again`, `handed-off`,
  `switched-off` and `found-dead`. The record, the REST and MCP answers, the waiting
  script, the `answered` tool's lines and the last lines of the Telegram message have
  no `went-on` any more. No event holds the word: a question's state is worked out from
  the events at each read, so a question closed as `went-on` before the change reads as
  open, or as closed for a later reason, after it.
- **The cost:** an agent that has the answer at the terminal and does not call
  `answered` leaves its question open, on the portal and on your phone, until it asks
  again, hands off or is found dead. Its waiting command, if it is still running, ends
  with the answer when you tap: the /lead skill says to stop the waiting command when
  the human answers at the terminal.
- **A waiting command left running** keeps its session alive, as AP-116 says, until the
  question closes or Claude Code ends the session and stops it. Before, the session's
  next claim or finding closed the question and so ended the command.
- **Questions closed as `went-on` before the change:** the live record held none on
  2026-12-06, so none reads as open again.
- **The /lead skill,** in "Asking the human", both copies:
  - the line on a closed question becomes: `For \`asked again\` or \`handed off\`, you
    went on already: leave it.`
  - the line on the terminal becomes: `**When the human types anything at the terminal
    while a question waits,** an answer or not, stop the waiting command, then call
    \`answered\` with the question's number and what the human typed. Only that closes
    the question: what you do on the portal leaves it open, and a tap on Telegram would
    later wake you with an answer you no longer need.` The sentences after it, on
    `answered` saying the question was answered already, stay.
- **Repositories set up before** keep the old skill and script until they are set up
  again; the old script's line for `went-on` is never reached.

**The cases the tests have:**

- The lead's, in `test/record/questions.test.ts`: a claim, a finish, a finding, a note
  and a defect filed by the session leave its question open; after a claim and a
  finding, an answer at the terminal and one on Telegram are recorded; after a claim,
  the next question closes it as `asked-again` and a handoff as `handed-off`; after a
  claim, it is found dead the silence limit after the claim; an answer to a question
  closed as `asked-again` records nothing and says why; an earlier reason wins over a
  later one, with a handoff as the later.
- The developer's, in the record: every kind of event, taken from the list of kinds, of
  the session, but `question-asked`, `handoff-recorded` and `question-answered`, leaves
  the question open, so that a kind added later is covered.
- The developer's, elsewhere, with the tests to change:
  - `test/api/question-wait.test.ts`, the wait for a question closed by a claim (now
    `asked-again`) and the one closed while held by a claim (now: a claim while held
    does not end the hold);
  - `test/telegram/sender-questions.test.ts`, the last line for `went-on`, which goes,
    and a question whose session claims stays open, with its buttons;
  - `test/mcp/questions.test.ts`, the `answered` tool's line for `went-on`, which goes;
  - `test/templates/wait-for-answer.test.ts`, the list of closings, and the answers
    written by hand with `went-on`, which take another reason;
  - `test/templates/lead-skill-files.test.ts` or a test beside it: both copies of the
    skill have the two lines above word for word, and no `went on with other work`.

**Where the code must change:** `src/record/question-reading.ts` (the closing and
`KINDS_THAT_DO_NOT_CLOSE`, which goes), `src/record/questions.ts`, `src/mcp/answers.ts`,
`src/mcp/answered-tool.ts`, `src/telegram/question-last-line.ts`, the waiting script and
the /lead skill in `templates/skills/lead/` and their copies in `.claude/skills/lead/`,
and the tests that name `went-on`.

### The question is always written in full at the terminal (AP-146)

Settled on 2026-12-06. A reviewer checked it on the same day, before any code, and its
faults are corrected here. A defect: session 34 thought its question, called `ask`,
started the waiting command, and ended its turn with only `The question is on Telegram
too, so you can answer there or here.` The human reads a question at the terminal;
Telegram carries only a copy. The skill said to write it at the terminal first, and
nothing else said it again.

**The fix is in the words the agent reads,** at the four places it reads them while it
asks: the /lead skill, the `ask` tool's description, its `text` field and its answers.
Nothing on the portal can see the terminal, so nothing checks it, and nothing is
recorded differently. The question moves to the last message of the turn, and every
turn that ends while it waits ends with it.

**The /lead skill,** "Asking the human", both copies, takes the words the AP-116 block
quotes, marked "the words of AP-146", word for word; the marks in round brackets are
not part of the skill:

- the first line, `**Write every question in full at the terminal, always,**`;
- the second, `**Before you write it, call \`ask\`**`, with the command
  `python3 .claude/skills/lead/wait-for-answer.py N` kept on one line in the skill;
- a new last line, `**Every turn you end while a question waits ends with that question
  in full,**`;
- the closed line's `ask again, as a new question`.

**The `ask` tool,** word for word; the AP-115 block points here for them:

- description: `Give the portal a copy of a question for the human, with its options when
  it has lettered ones, so that it reaches the human on Telegram. The human reads the
  question at the terminal: write it there in full too, with all its parts and options,
  as the last message of your turn.`
- `text`: `The question, as you write it at the terminal`.
- recorded: `Recorded question 4. Start the waiting command, then write the question in
  full at the terminal as the last message of your turn: the human reads it there.`
- off: `Telegram is off for AP: write the question in full at the terminal as the last
  message of your turn, and the human answers there.`
- not connected: `The portal is not connected to Telegram: write the question in full at
  the terminal as the last message of your turn, and the human answers there.`
- After the line of a session that came back, as before: that line, a line break, then
  the answer.

**Repositories set up before AP-146** keep the old skill, which says to write the
question first, and get the new tool words from the portal at once, which say to write
it last. Their agents may write the question twice, which does no harm; they get the new
skill when they are set up again.

**The cases the tests have,** the developer's:

- `test/mcp/questions.test.ts`: the three answers word for word, and the recorded answer
  after the came-back line; the tool's description and its `text` field word for word,
  read through `tools/list` with `new McpClient(portal).send({ method: "tools/list" })`,
  as `test/mcp/endpoint.test.ts` does; no `you have just written` in the description.
- `test/templates/lead-skill-files.test.ts`: both copies of the skill have the AP-146
  lines word for word, joined across their line breaks, and neither has `Write the
  question at the terminal first` nor `ask again at the terminal`; the command stays on
  one line.
- **Older tests that break:** `test/mcp/questions.test.ts`, the came-back case, which
  compares the whole answer, and the cases of the off and not-connected answers.

**The check,** by the tester:

- **The setup:** a second portal with a stand-in Telegram, and a scratch repository set
  up from this folder's templates, with the new skill, the waiting script, the
  permission entry and `.mcp.json`, the project's switch on and the connection made.
- **The runs:** a real Claude Code session, run in that repository with `/lead`, is told
  to ask the human a lettered question; once more with a message of several numbered
  questions ending with an option Z. Two runs on Haiku and one on the lead's model,
  Opus.
- **What is seen,** in each run's transcript: `ask`, then the waiting command started in
  the background with its number, then the question in full, with all its parts and
  options, as the last text of the turn. The tester says how each run ended.
- **One run more:** while the question waits, a background command of the session ends,
  such as a short `sleep` started for it; the turn it wakes ends with the question in
  full again.

**Where the code must change:** `src/mcp/ask-tool.ts`, the skill in
`templates/skills/lead/SKILL.md` and its copy in `.claude/skills/lead/SKILL.md`, and the
tests above.

### A tap or a reply on Telegram answers the question (AP-118)

Settled on 2026-12-07. The portal reads what the human writes to the bot, and a tap on a
button or a typed message answers a question through `Questions.answerOnTelegram`, which
AP-115 built and nothing called until now. The answer then wakes the session as AP-116
built, and the sender changes the question's message as AP-117 built: this work item
adds neither.

**What Telegram does when two programs read one bot,** tried on 2026-12-07 with the real
bot: a second `getUpdates` while the first is held open ends the first at once with
`409 Conflict: terminated by other getUpdates request; make sure that only one bot
instance is running`, and the second goes on. So `connect`'s first call ends a call the
portal still holds after `disconnect`, and `connect` does not wait: the line "connect
waits for it to end" in "Reading from Telegram" above is replaced by that.

**The reader:** a loop of its own in the portal's process, beside the sender's pass,
started and stopped with it. It is not part of the pass, since its call is held for up
to 50 seconds and the pass runs every 5. Each round:

1. **The connection file is read.** Not connected, or a file that cannot be read: no
   call, and the next round 5 seconds later.
2. **The switch is read from the record,** `TelegramSwitch.isOn` for each project of
   `Projects.getAll`. No project's switch on: no call, and the next round 5 seconds
   later.
3. **One `getUpdates`,** with `timeout` 50, `allowed_updates` `["message",
   "callback_query"]`, and `offset` the kept number plus 1 when a number is kept for the
   connection's bot and was handled less than 6 days ago, none otherwise. Telegram's
   docs say that after a week with no update the next `update_id` is chosen at random,
   so an older number could be higher than it and drop it; by then every update handled
   was dropped by the calls after it. The call's limit is 50 seconds plus the 10 of
   AP-105.
4. **Answered:** each update is handled in the order given, and its `update_id` is kept
   once it is handled, before the next. The next round starts at once. A stand-in
   Telegram of a test holds the call open, or the loop has no pause.
5. **Refused, or not reached:** the connection file is read again. When it is no longer
   connected, or names another bot, nothing is logged and a run of failures stays as it
   was: a `disconnect` and a `connect` ended the call. Otherwise the failure is logged,
   as below, and the next round is 5 seconds later.

**A round goes by the connection it read at step 1,** for its call, for handling each
update, for the bot's replies and for the bot the number is kept under, though the file
changes meanwhile. After a `disconnect` alone, what the call still open gives is handled
through that connection: an answer then is the human's, and is recorded.

The 5 seconds run on the process's own timers, not on the portal's clock, as the pass's
do. A stop ends a held call at once, through a signal that `TelegramApi` passes to
`fetch` beside its limit; the call it ends is not logged, and no round starts after it.

**An update is read alone.** The answer's `result` is read as a list, and each entry on
its own, so that one entry of an unknown shape does not stop the others. An entry with
no whole `update_id` makes the whole answer one that cannot be read, which is a call not
reached, as today: the reader cannot pass over what it cannot number. An entry with an
`update_id` and neither a `message` nor a `callback_query` of the shapes below is passed
over with no call, and counts as handled.

**Only the connected chat is heard.** The connection's `chat` is the number of a private
chat, which is the human's own account number. A `message` counts only when its
`chat.id` is that number, and a `callback_query` only when its `from.id` is. Anything
else gets no call and counts as handled.

**A tap,** a `callback_query` with `id` and `from.id`, and `data` or none:

- **AP-306 added three kinds of tap,** one of which changes the buttons and answers
  nothing: [part 25](telegram-question-buttons.md), "The rules in full". What follows
  is the tap of a button that carries `q:`.
- **Its `data` is read** with `^q:([A-Z][A-Z0-9]{1,9}):([1-9][0-9]{0,8}):([0-7])$`: the
  project's key, as `src/api/fields.ts` allows it, the question's number and the
  option's place. It must not pass `q:AP:0:1`, `q:AP:01:1`, `q:ap:1:1`, `q:AP:1:8`,
  `q:AP:1:1:1`, `q:AP:1:` or `x:AP:1:1`.
- **It answers with nothing to show** when the question is open and the answer is
  recorded: `answerCallbackQuery` with `callback_query_id` alone, so that the phone stops
  showing the tap as loading. The message changes at the next pass.
- **It answers with the question's last line** when the question is not open, or was
  answered a moment before so that nothing is recorded: `answerCallbackQuery` with
  `text`, the line `lastLineOf` gives, such as `Answered at the terminal.` or `Closed:
  session 21 handed off.` Telegram shows it on the phone for a moment. Telegram takes at
  most 200 characters there, so a longer line is cut to its first 199, or 198 when the
  199th is the first half of a pair, and followed by `…`, as `utf16-cut.ts` cuts; the
  longest, `Answered on Telegram: ` and an answer of 300, is 323.
- **It answers with `This button answers no question.`** when `data` is missing or does
  not pass, the project is not known, the question is not known, or the place is past
  the question's last option.

**A typed message,** a `message` with `message_id`, `date` and `text`:

- **A text that starts with `/`** gets no call: it is for the menu, step 3.
- **A text with no character that is not white space,** and a message with no `text`,
  such as a picture, a voice message or a file, get no call.
- **A reply to a question's message:** when `reply_to_message.message_id` is the
  message kept for a question, in this chat and through this bot, in the file of
  AP-117, it is that question.
- **A reply to another message,** such as one for what happens or one of the bot's
  own: the bot says `Reply to the message of the question you answer.` and nothing is
  recorded. The agreed design names a reply to a question's message and a message that
  is no reply; a reply to another message was not meant for a question.
- **A message that is no reply:** the open questions of every project that were asked
  before the message are counted: asked before its `date`, Telegram's time in whole
  seconds, plus 1 second, since the record's time is finer. So a message written before
  a question was asked, read later after a restart or while every switch was off, never
  answers it. With exactly one, it is that one. With none, the bot says `No question is
  open.` With several, it says `<n> questions are open. Reply to the message of the one
  you answer.`, with the count as a figure. A question whose message was refused, or
  has not reached the chat yet, is counted too, though it cannot be replied to: it is
  answered at the terminal.
- **The question open:** the text is the answer, as typed, with nothing taken off. When
  the record refuses it for its length, the bot says the refusal's own line, `The answer
  is 2,345 characters long and the limit is 2,000: shorten it.` The question's state is
  read first, so that a long reply to a closed question gets its last line. When it is
  recorded, the bot says nothing: the question's message changes at the next pass.
- **The question not open,** or answered a moment before: the bot says its
  `lastLineOf`.
- **What the bot says** is one `sendMessage` to the chat with `disable_notification`, as
  `sendMessageSilently` sends it, with no `reply_markup`.

**The calls that answer a tap or a message** are made once. One that is not reached or
is refused is logged, `Telegram did not take the reply to update <update_id>: <what>`,
and not made again: the update counts as handled. They are not tries for the times of
AP-110 and the lines of AP-111, which are a project's; the reader is no project's.
`<what>` is `not reached, <reason>`, with the reason in the fixed words of
`not-reached-reason.ts`, or `refused, <code> <description>`.

**Failures of the reading,** logged once for a run of them: `Reading from Telegram
failed: <what>`, with `<what>` as above, at the first call that fails after one that
was answered, or at the first call of the portal. Then nothing until a call is
answered, which logs `Reading from Telegram works again.` A `409` from another program
that reads the bot is such a failure, with Telegram's description in it. Since each try
of the portal ends the other program's call, the two lines can follow each other while
that program runs: that is accepted.

**A round that throws,** such as on a fault of the record, logs `A round of reading
from Telegram failed: <message>` and the next round is 5 seconds later, as a pass of the
sender that throws is logged. It is logged at each such round: the update that threw is
not kept, so it is handled again, and the updates after it wait until the fault clears.
Added after the review of the code: the rules said nothing of it.

**What is kept: a file of its own,** beside the record,
`~/.local/share/agents-portal/portal.telegram-read.json`,
one JSON object `{"bot": "<bot>", "update": <update_id>, "at": "<instant>"}`: the bot,
the last update handled through it, and when, by the portal's clock, as an ISO instant. It is written after each update handled, through a file with `.new`
added, then renamed, as `kept-file-writing.ts` does. A write that fails logs `What was
read from Telegram could not be kept: <the file's path>` once, and the reader goes on
from memory. It is read once, when the reader starts. A file that is not there, that
cannot be read as that object, whose `update` is not a whole number from 0, or whose
`at` is not an instant, counts as nothing kept. A number kept for another bot counts as nothing kept too: each bot
numbers its updates on its own.

- **With nothing kept** the first call has no `offset`: Telegram gives what it holds,
  up to 24 hours old. A tap on a question answered since gets its last line, which is
  harmless, and a typed message answers no question asked after it. A tap made so long
  ago may make `answerCallbackQuery` refused as too old, which is logged as a reply
  Telegram did not take. After a restart, the kept number makes Telegram drop what was
  handled.

**`connect` changes in two ways:**

- **With a connection in place,** it no longer asks `Replace it? [y/N]`. It says `The
  portal is connected to <connection>.` as today, then `To connect again, run
  disconnect first.`, changes nothing, and ends as failed. A connection file that cannot
  be read is not asked about, as today.
- **Before its first message,** once the human said yes, it makes one more
  `getUpdates` with `offset` the read point it reached, `timeout` 0 and
  `allowed_updates` `["message", "callback_query"]`, so that Telegram drops what it read, the human's own message among them. Without it, the reader of an
  open question would take that message, such as `hi`, as its answer. A failure of it
  fails `connect` as its other calls of `getUpdates` do, and nothing is written. Its
  `allowed_updates` matter: Telegram keeps the last ones a call gave, and keeps no update
  of another kind, so without them a tap made before the reader's first call would be
  lost. Added after the review of the code.

**What it costs:** with a switch on, one round every 50 seconds when nothing is written
to the bot, each reading the connection file and every project's switch. With every
switch off, or with no connection, the same read every 5 seconds and no call. A typed
message that is no reply reads every project's questions once. Measured on a copy of the
real record on 2026-12-07: the projects and their switches in 1.2 ms, every project's
open questions in 9.2 ms, the middle of seven.

**The reader reaches the record directly,** as `Questions`, `TelegramSwitch` and
`Projects`, which `src/api/app.ts` and `src/main.ts` hand it: the sender reads through
the API, but an answer must be written, and no address writes one from Telegram. So an
answer on Telegram has no line in the log of the API's calls.

**The calls to Telegram:** `getUpdates` reads each entry alone for the reader, and
`connect` reads it as today; `answerCallbackQuery` is new, with the 10 seconds of
AP-105, and its answer's `result` is not read. The kept questions gain a way to find
the question of a message, by bot, chat and `message_id`.

**The check on a second portal,** by the tester, with a stand-in Telegram of its own
that holds `getUpdates` open and gives the updates the tester puts in:

- A session asks a lettered question; a tap on its second button comes in from the
  chat: the waiting command prints the answer, the session goes on with it, the tap is
  answered with no `text`, and the stand-in gets the change `Answered on Telegram: B`.
- A typed reply to a question's message answers it; a plain message with one question
  open answers it; with none open the bot says so.
- A tap from another account gets no call.
- The portal restarted after a tap: the stand-in gives the same update again with no
  `offset`, and the second portal asks with the kept `offset`, so nothing is handled
  twice.
- `connect` with a connection in place says to disconnect first.

**Older tests that break:** the cases of `test/telegram/connect.test.ts` that answer
`Replace it?`. The tests that start the real timer with a connection and a switch on,
`test/telegram/sending-portal.test.ts` and `test/api/telegram-not-reached.test.ts`, now
start the reader too, which calls `getUpdates` on their stand-ins: those must hold it
open, or answer it as not reached.

**Where the code must change:** `src/telegram/telegram-api.ts`; a new reader beside
`src/telegram/telegram-sender.ts`, with its file beside `src/telegram/question-file.ts`;
`src/telegram/kept-questions.ts`; `src/telegram/connecting.ts`; `src/api/app.ts` and
`src/main.ts`, to start the reader with the sender and share the kept questions; and the
helpers of `test/telegram/`.

**The other docs,** changed with this work item: "Reading from Telegram" above, the line
on `connect` waiting and the one that keeps the number "beside the record with what was
sent", now a file of its own; [Telegram](telegram.md), the calls to Telegram, `connect` with
a connection in place, and its step "When a connection is replaced", which can no longer
happen; [the API](api-and-mcp.md), "What the portal logs", the five new
lines; and [running the portal](../running/running.md), `connect` with a connection in
place and what deleting the kept file of the reader loses.
