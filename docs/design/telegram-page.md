# Design: the Telegram page, and every question recorded

Status: agreed on 2026-12-07. Built so far: asking with the switch on or off, with
AP-164, and what a turn of the switch does to a question that waits, with AP-165. The
pages are not built yet. Changed on 2026-12-08, at the human's word, on a sample: the
Activity page has no section of questions, and a question that waits is opened from the
timeline or from "Work" and answered there with a click on an option.

Part 13 of the design. It says how two things of the [scope](../scope/scope.md),
"Telegram", work: a question is recorded with the switch on or off, and one page for the
whole portal shows how Telegram stands. It builds on [Telegram](telegram.md), part 10,
and on [questions and answers on Telegram](telegram-questions.md), part 11, and changes
both. It also says anew what the Activity page and the Item page show of a question:
part 11 had that in "The API and the pages", and none of it is built.

The exact rules of each work item are written into this doc when the work item is
built, as in parts 10 and 11.

## What changes for the portal

- **A question no longer depends on Telegram.** Until now `ask` recorded nothing with
  the switch off or with no connection, and a turn off closed every open question.
- **A page for the whole portal.** Until now every page was a page of one project.
- **The portal keeps why Telegram was not reached.** Until now the reason went to the
  log alone.
- **A second place for the switch.** It is the same switch, turned the same way.

## Every question is recorded

- **`ask` records the question whatever the switch says,** and with or without a
  connection. Its answer always starts with `Recorded question N.`, so the agent
  always starts the waiting command. An agent still needs to know nothing of the
  switch.
- **`ask` still refuses** a session that ended and a text or options that do not fit.
  Nothing else.
- **The switch decides one thing: whether the question goes to Telegram.** With the
  switch on and a connection, it is sent, as today. Otherwise it is recorded and shown
  on the pages, and nothing leaves the machine.
- **The answer comes at the terminal, as today:** the agent stops the waiting command
  and calls `answered`. Nothing changes there.
- **A session that waits for you is never found dead,** with Telegram on or off: the
  waiting command is its sign of life. Until now, with Telegram off, a session that
  waited for 30 minutes was found dead and lost its claim.
- **Waiting on a human is measured for every question,** not only for those asked with
  the switch on.

**When a question is closed**

A question is open from `ask` until it is answered, its session asks again or hands
off, or its session is found dead. A turn of the switch closes nothing any more.

- **Questions that a turn off closed before this change** are read anew, as everything
  worked out from the events is. Each reads as closed by what its session did next:
  asked again, handed off or found dead. One whose session is still live and did none
  of the three reads as open again.

**The switch is turned off while a question waits**

- **The question stays open,** and waits at the terminal.
- **Its message on Telegram loses its buttons** and gains the last line `Telegram was
  turned off for AP. Answer at the terminal.`
- **A tap or a reply for a question of a project whose switch is off answers nothing.**
  The bot says the same line. It follows from the scope: with the switch off the portal
  reads nothing from Telegram for that project.

**The switch is turned on while a question waits**

- **Each open question of the project is sent to Telegram then,** as a new message with
  its buttons, with a sound. So you turn the switch on when you leave the desk, and
  answer from away.
- **A question that had a message before,** from a time when the switch was on, gets a
  new one. The old message keeps its last line. A reply to either answers the question.
- **A question that Telegram refused is not sent again,** as today.
- **The messages for what happens stay as they are:** only what happens from the turn
  on is sent.

**The portal is connected while a question waits**

- **With the switch on, each open question is sent once the connection is there.** The
  sender does that already: it sends each open question it has no message for.

**The `/lead` skill**

- **It loses the case of Telegram off:** `ask` answers `Recorded question N.` in every
  ordinary case. What is left beside it is a refusal, or no answer from the portal.
- **It loses `Telegram was turned off`** among the lines the waiting command can end
  with.
- **A repository set up before** keeps working with its older skill: the older words
  cover the new answers.

## The Activity page

Changed on 2026-12-08, at the human's word, on the sample
[activity-questions-look.html](samples/activity-questions-look.html). Until then the
page was to have a section "Questions waiting for you" first, and no answering. The
human chose instead to open a question where the page already says that a session
waits, and to answer it there.

**Where a question that waits is opened**

- **The timeline:** the words in the lane's head, `? waits for your answer, for 3 min`,
  open the question. They are there since AP-176.
- **"Work":** a work item whose session has an open question says so under "Held by":
  `waits for you for 3 min`. These words open the question too.
- **Both look like a button when the pointer is on them:** a background and a border
  of the colour of a question.
- **There is no section of questions.** A session that waits is live, so its lane is
  on the timeline, whether it holds a work item or not.

**The question, opened**

- **A dialog over the page.** Its head is the question's line: `Question 63 · session
  48, on AP-119 (title) · waits for 3 min`. "on ..." is left out when the session held
  no work item when it asked.
- **Then its text in full, line by line, as the agent wrote it.**
- **An option is a line of the text that starts with a capital letter, a full stop and
  a space,** such as `B. Put the folder first`. Each such line is in a box of its own,
  with room between the boxes. A line that starts with a number and a full stop, such
  as `2. Answering on the page:`, starts a numbered question when an option line comes
  under it before the next numbered line, and those options are its own.
- **The option Z stands apart:** more room above it, a star before it and a dashed
  border of the colour of a question.
- **Under the text, one line:** `Click an option to answer. It goes to the session that
  asked, as if typed at its terminal.`
- **A question whose text has no option line** has no box to click. The line under
  it reads `Answer at the terminal of session 48.` Until AP-307 a question asked with
  no options had no box either, whatever its text held.
- **There is no box to type an answer in.** The human chose that on 2026-12-08.
- **It closes** with its ×, with Esc, and with a click outside it.
- **The page's update every 5 seconds leaves an open dialog as it is,** and the dialog
  does not close or move while the page under it changes.

**Answering**

- **A click on an option answers at once,** as a tap on Telegram does, when the text
  holds one numbered question or none: the answer is the letter, `B`.
- **With several numbered questions,** a click chooses that question's option and
  shows it chosen. The answer goes once every numbered question has one, as `1A, 2B`,
  in the order of their numbers, as numbers. A click on another option of the same
  question changes the choice. An option line above the first numbered question answers
  at once with its letter.
- **A click on Z answers `Z` at once,** whatever else was chosen.
- **The dialog then says what became of it:** `Answered: B. Session 48 goes on with
  it.` The page shows the new state at its next update.
- **Answered, the dialog closes by itself after 3 seconds,** with AP-207, on the sample
  the human agreed on 2026-12-08, `docs/design/samples/question-dialog-closes-look.html`.
  A thin green line at its foot shrinks over the 3 seconds, then the dialog fades out
  and shrinks a little. With reduced motion it closes with no fade and no line. Its ×,
  Esc or a click outside still close it sooner, and the closing is then forgotten: a
  question opened again later stays open.
- **When the question was no longer open, the dialog stays open and turns stale:** its
  border goes grey, its options dim and answer nothing, and the option clicked is struck
  through. A grey box above the text says it in two lines: `Too late: your click on B was
  not sent.`, then what the portal answers, `This question was answered already at the
  terminal: A. Session 48 goes on with that answer.` or `This question was closed:
  session 48 handed off.` For several numbered questions the first line reads `Too late:
  your answer 1A, 2B was not sent.`, and no option is struck through.
- **An answer that was not sent,** because the portal did not answer or refused it,
  changes nothing of this: the line says why, and the options stay to click again.
- **The session that asked wakes as with an answer on Telegram:** its waiting command
  ends with the answer, and the agent goes on as if the human had typed it.
- **Telegram:** the question's message says it was answered on the page, and its
  buttons answer nothing any more, as for an answer at the terminal.

**The Telegram line**

- **It links to the Telegram page.** Everything else about it stays.

**The feed**

Four sentences, each with the question's number and first words:

- `session 41 asked question 4: Questions on the Activity page, and a Telegram…`
- `session 41 was given the answer to question 4 at the terminal: z`
- `question 4 of session 41 was answered on Telegram: Z`, which has no who, as a push
  has none: the record knows no human.
- `question 4 of session 41 was answered on the page: B`, with no who, as on Telegram.

These are not sent to Telegram as lines: the question itself is.

## The Item page

- **A section "Questions",** after "Notes" and "Findings" and before "Time".
- **Each question asked while a session held the work item,** oldest first: its number,
  its session, when it was asked, and its text in full.
- **Then what became of it:** `Waits for you for 12 min.`, or `Answered at the terminal
  after 3 min: z`, or `Answered on Telegram after 3 min: Z`, or `Closed after 12 min:
  session 41 handed off.` An answer is shown in full.
- **A work item with no question** shows the section as the page shows "Defects
  caused" with none.

## The Telegram page

- **One page for the whole portal,** at `/telegram`. Like the Projects page, built on
  2026-12-08 with AP-18, it is not a page of one project.
- **Reached from** the Telegram line of every Activity page, and from the Projects page:
  the work item that builds this page adds that link.
- **As of loading,** like every page but the Activity page. It says when it was loaded.
  After a turn of a switch it loads again.

**The section "Connection"**

- **Connected:** `Connected to the account <account>, through the bot @<bot>.` with
  the command that disconnects. Both names are the ones `connect` showed.
- **Not connected:** `Not connected.` with the command that connects.
- **The file cannot be read:** it says so, with the reason the portal has.
- **Not shown: when it was connected.** The portal does not keep it.

**The section "Projects"**

One row for each project, in the order of their keys:

| Column | What it shows |
| --- | --- |
| Project | Its key and name, with a link to its Activity page. |
| Switch | `on since 14:02` or `off`, with the button that turns it. With no connection a switch that is off has no button, as on the Activity page. |
| Reached | `not reached since 14:02:07: no answer within 10 s` while the last try failed. Otherwise the last time it was not reached: `last not reached from 14:02:07 to 14:03:12: the connection failed`. With none since the portal started: `reached at every try since 13:40`, the time the portal started. For a project whose switch is off: nothing. |
| Questions waiting | How many, with a link to them below. |

- **Why it was not reached** is the reason of the last try that failed, in the words
  the log has: no answer within some seconds, the connection failed, the answer could
  not be read, or refused with 429.
- **It is kept in memory, as the time is today,** and starts anew with the portal. So
  the page says since when the portal runs.

**The section "Questions"**

One part for each project that has a question, headed with the project.

- **Those that wait first,** each with its line, as the Activity page's dialog has it,
  its text in full, and where to answer: `Answer at the terminal of session 41, or on
  Telegram.` The last four words are there only while it has a message on Telegram
  with its buttons.
- **Then the 50 newest of the others,** newest first. Each is one line with its number,
  its session, its work item, when it was asked and its first words, and under it what
  became of it, in the words of the Item page. Its text in full opens under the line.
- **With more than 50,** one line says how many older ones there are, and that the
  API has them all.

**What it changes**

- **The switch, and nothing else.** A question is answered at the terminal, on
  Telegram, or since 2026-12-08 on the Activity page.

## The API

- **`POST /projects/{project}/questions`** always records, but for the refusals above.
  Its answer no longer has a reason for not recording.
- **The Activity answer gains `questions`:** the project's open questions, each with
  its number, session, work item with the title, text, options, time asked, and whether
  it has a message on Telegram with its buttons.
- **`POST /projects/{project}/questions/{number}/answer-on-page`,** new, takes
  `{ answer }` and answers as the answer address does: `{ recorded, question }`. It
  records the answer with `where` set to `page`, by no session, as an answer on
  Telegram is. Added on 2026-12-08.
- **A started work item in the Activity answer gains its session's open question:** the
  number and the time asked.
- **`GET /api/telegram`,** new, is what the Telegram page shows: the connection, and
  for each project its switch, what is kept of not reaching Telegram, and its
  questions.
- **The Item answer gains the work item's questions.**
- **The feed gains the four sentences.**
- **Not changed:** the answer address, the waiting address, the list of a project's
  questions and the address of the switch.

## What it costs

- **The agents:** with Telegram off, one tool call and one background command for each
  question, and one more call for the answer. Until now it was one call. With Telegram
  on, nothing changes.
- **The portal:** the Activity answer reads the project's questions at each asking,
  every 5 seconds for an open page. The sender reads them at that pace already. Each
  work item that touches an answer times it before and after, as
  [running the portal](../running/running.md) says.
- **No new dependency.**

## What changes in the other docs when it is built

- [Questions and answers on Telegram](telegram-questions.md): `ask` with the switch
  off, when a question is closed, the message at a turn of the switch, and "The API and
  the pages", which this doc replaces.
- [Telegram](telegram.md): the switch is on two pages, and the reason is kept.
- [The API](api-and-mcp.md): the answers above, the `ask` tool and the `/lead` skill.
- [The pages](pages.md): a ninth page, the Activity page's section and the Item page's
  section.
- The `/lead` skill, in this repository and in the templates.

## The work items

Six, in this order. The first four are in slice 16, "You answer an agent's question
from Telegram". The last two are in a slice of their own, slice 18, "You see on one
page how Telegram stands". They were made on the portal on the day this design was agreed.

1. **AP-164, every question is recorded, with Telegram on or off:** `ask`, its address
   and its tool, and the `/lead` skill. A turn off still closes the questions that wait.
2. **AP-165, a turn of the switch keeps the questions that wait:** the record's rule for
   closing, the message at a turn off, a new message at a turn on for a question that
   had one, and a tap or a reply with the switch off. The rule for closing was moved here from the first work
   item on 2026-12-07, when the build began, so that the record and Telegram agree after
   each of the two.
3. **AP-119, the Activity page shows the questions that wait for you:** the dialog
   opened from the timeline and from "Work", answering in it with a click, the address
   that takes that answer, and the feed's four sentences. Changed to this on 2026-12-08;
   until then it was a section of questions, with no answering.
4. **AP-166, a work item's page shows its questions with their answers.** It was a
   part of AP-119.
   AP-207, the dialog closes by itself after an answer and turns stale when the
   question was no longer open, was added to AP-119's dialog on 2026-12-08, as a change
   of look only.
5. **AP-167, one answer of the API says how Telegram stands:** `GET /api/telegram`, and the reason kept.
6. **AP-168, the Telegram page,** with the link to it from the Telegram line of every
   Activity page.

## Left out

- **Typing an answer on a page.** The Activity page answers with a click on an
  option. Until 2026-12-08 answering on a page was left out whole.
- **Answering on the Telegram page and on the Item page.**
- **The messages for what happens,** on the Telegram page. The Activity page's feed has
  what happened.
- **A message that Telegram refused.** It counts as reached, as today, and the log has
  it.
- **Whether reading from Telegram works.** AP-118 builds the reading and logs its
  failures. The page can gain it once that is built.
- **When the portal was connected.** Nothing keeps it.
- **A page that updates itself.** The Telegram page is as of loading.
- **More than the 50 newest answered questions** on the page. The API has them all.

## The rules in full

### Every question is recorded (AP-164)

Written on 2026-12-07, before the code. This block left a turn of the switch as it
was, closing every open question of the project as `switched-off`. AP-165, the block
after this one, changed that on the same day: where this block says `switched-off` or
"until AP-165", that block holds.

**Asking, in the record**

- **`ask` takes the asking alone and answers with the question.** It no longer reads the
  switch, and the connection is no longer passed to it.
- **It refuses what it refused,** in the order it did: a session that is not known or
  has ended, then a text or options that do not fit. Nothing is added then.
- **So a question is recorded** with the switch off, in a project that was never
  switched on, and with no connection, open, with the next number of its project.
- **Every ask closes its session's earlier open question as `asked-again`.** Until now
  an ask that recorded nothing left it open. That case is gone.
- **A question asked with the switch off stays open at a turn on.** A turn off after
  that closes it as `switched-off`, as it closes every open question. With the switch
  off all along nothing closes it but an answer, its session asking again, a handoff or
  a death: a turn to what the switch is already adds no event, in
  `src/record/telegram-switch.ts`, `turn`.

**The address**

- **`POST /projects/{project}/questions` answers `{ question }`,** as the waiting
  address does. `recorded` and `because` are gone from this answer. The answer address
  keeps its `{ recorded, question }`.
- **It no longer reads the connection file.** The session's sign of life is recorded
  first, as before, also for an ask that is refused.

**The tool**

- **`ask` answers one line for every question recorded:** `Recorded question N. Start
  the waiting command, then write the question in full at the terminal as the last
  message of your turn: the human reads it there.` Its two lines for Telegram off and
  for no connection are gone.
- **Its description:** "Give the portal a copy of a question for the human, with its
  options when it has lettered ones: it is recorded, and it reaches the human on
  Telegram while Telegram is on. The human reads the question at the terminal: write it
  there in full too, with all its parts and options, as the last message of your turn."
  AP-307 changed its first sentence: [part 25](telegram-question-buttons.md), "The
  rules in full", has the words.

**On Telegram**

- **The sender is not changed.** It sends an open question only while the project's
  switch is on and the portal is connected, when it keeps no message for it:
  `src/telegram/question-pass.ts`, `#take`. So a question asked with the switch off is
  sent at the first pass after the switch is turned on, and one asked with no
  connection at the first pass after `connect`, however old it is.
- **A typed message that is no reply counts only the open questions of projects whose
  switch is on, and was turned on no later than the second the message was written.**
  Today it counts those of every project: `src/telegram/question-lookup.ts`,
  `findOpenAskedBefore`. The record has the time of the turn:
  `src/record/telegram-switch.ts`, `onSince`. It is held against Telegram's date of the
  message, which is in whole seconds: a turn on within that second, after its start,
  does not count, so that a message is rather not taken than taken wrongly.
- **Why the time of the turn:** with the switch off the portal reads nothing, and
  Telegram keeps what was typed for 24 hours. Without it, a message typed while the
  switch was off would answer a question asked with the switch off, once the switch is
  turned on and the message is read. The rule that a question counts only when it was
  asked before the message stays beside this one.
- **With no question counted the bot says `No question is open.`,** as it does today.
- **A question of a project whose switch is off can have a message on Telegram, with
  its buttons, in one narrow case.** The sender reads the switch at the start of a
  project's pass and the questions some seconds later, after it sent what happened:
  `src/telegram/telegram-sender.ts`, `#passProject`. A question asked in those seconds,
  just after a turn off, is sent. A tap or a reply then answers it, when another
  project's switch is on and the portal reads. AP-164 leaves this as it is: AP-165
  takes the buttons off such a message at the next pass, and lets a tap or a reply for
  it answer nothing.

**The `/lead` skill, here and in the templates**

- **"When `ask` answers anything else, Telegram off, not connected, a refusal or no
  answer,"** becomes "When `ask` answers anything else, a refusal or no answer,".
  `test/templates/lead-skill-files.test.ts` holds the words.
- **The line on `Telegram was turned off` stays** until AP-165.

**The other docs**

- [Questions and answers on Telegram](telegram-questions.md): "The tools", `ask` with
  the switch off and an ask that leaves the question before open; "What is recorded",
  only while the switch is on; and the blocks of AP-115, AP-146 and AP-118, where they
  give the lines for Telegram off and no connection and count the open questions of
  every project.
- [The API](api-and-mcp.md): the answer of the address and the tool's lines.

### A turn of the switch keeps the questions that wait (AP-165)

Written on 2026-12-07, before the code.

**In the record**

- **A turn of the switch closes no question.** The question reading no longer reads
  `telegram-switched`: `src/record/question-reading.ts`, `apply`. A question is closed
  by its session asking again, its handoff or its death, and by nothing else.
- **`switched-off` is no reason any more.** It leaves the reasons a question can be
  closed for, and every text for it goes: the last line of a message on Telegram, the
  waiting script's line `Telegram was turned off for AP`, and the same words in what
  the tool `answered` says of a question that is closed.
- **Older events are read by the new rule.** A question that a turn off closed before
  reads as open from that turn on, until what its session did next: closed as
  `asked-again`, `handed-off` or `found-dead` at the time of that, or answered when an
  answer was recorded for it. On 2026-12-07 the real record had 33 questions, and one
  of them closed by a turn off.
- **An answer for a question that is open is recorded whatever the switch says:**
  `answered` at the terminal with the switch off records, with where `terminal`. The
  record does not hold back an answer given on Telegram either. The reader does: "A
  tap, a reply and a typed message" below.

**The message on Telegram, at each pass of the sender**

The sender passes a project whose switch is off too, as it does today. For each
question of the project, by what it keeps of it for this chat and this bot:

| The question | The switch | Kept for it | What the sender does |
| --- | --- | --- | --- |
| open | on | nothing | Sends it, as today. |
| open | on | a message with its buttons | Nothing. |
| open | on | a message already changed | Sends it again, as a new message with its buttons and a sound. It keeps the new message, and the older one beside it. |
| open | on | refused | Nothing: a question that Telegram refused is not sent again. |
| open | off | a message with its buttons | Changes it: the buttons go, and its last line reads `Telegram was turned off for AP. Answer at the terminal.` It is then kept as changed. |
| open | off | anything else | Nothing. |
| not open | on or off | a message with its buttons | Changes it with the line for its answer or its closing, as today. |
| not open | on or off | anything else | Nothing. A message changed at a turn off keeps that line when its question is answered or closed later. |

- **A message of an open question is changed only at a turn off,** so "already changed"
  for an open question means that. A change that Telegram refused counts as changed,
  as today, and is not tried again.
- **The older messages of a question are kept with it,** so that a reply to any of them
  finds the question. They are of the same chat and bot as its newest message: what is
  kept for another chat or bot counts as nothing kept, as today, and is replaced whole.
  A file kept before this work item has none, and reads as before.
- **Two narrow cases are left as they are.** A turn off and a turn on within one pass,
  or while Telegram is not reached, leave the first message with its buttons, and no
  new one is sent. A turn off in the seconds between the sender's read of the switch
  and its read of the questions can send a question once more, with a sound, and the
  next pass takes its buttons off.
- **A call that does not reach Telegram** is tried again at the next pass, as today,
  for the change at a turn off and for the new message at a turn on alike.
- **The narrow case of AP-164** ends here: a question sent just after a turn off is an
  open question with the switch off and a message with its buttons, and the next pass
  changes it.

**A tap, a reply and a typed message**

- **A tap for an open question of a project whose switch is off answers nothing.** The
  bot answers the tap with `Telegram was turned off for AP. Answer at the terminal.`
- **A reply to a message of such a question answers nothing,** and the bot says the same
  line.
- **Both are judged by the switch as it is when the portal reads them.** A tap or a
  reply made while the switch was off and read after a turn on answers the question: it
  names its question, as a typed message with no reply does not.
- **A typed message that is no reply** keeps the rule of AP-164.
- **A reply to an older message of a question answers it** as a reply to its newest
  message does.
- **For a question that is not open** the bot says what it says today: where it was
  answered, or why it was closed. That comes before the switch: the line for the
  switch is for an open question alone. A tap that names no option of a question
  still gets `This button answers no question.`

**The waiting command and the `/lead` skill**

- **The waiting address is not changed.** A turn off no longer ends a wait: the
  question stays open, and the script waits on.
- **The script loses its line for `switched-off`,** in this repository and in the
  templates.
- **The skill's line** "for `Telegram was turned off` or `was found dead`, ask again, as
  a new question" becomes "for `was found dead`, ask again, as a new question", in both
  places.

**The other docs**

- [Questions and answers on Telegram](telegram-questions.md): "When a question is
  closed", "On Telegram" for the lines after a turn off, "The waiting command", and the
  note above its blocks.
- [Telegram](telegram.md), where it says when Telegram is called with the switch off.

### A work item's page shows its questions (AP-166)

Written on 2026-12-07, before the code. Not checked by a reviewer yet, and not built:
the session that wrote it handed off before the check ended.

**The Item answer**

- **`GET /projects/{project}/items/{item}` gains `questions`:** the questions of the
  project whose work item is this one, in the order of their numbers. Each is the
  question as `GET /projects/{project}/questions` gives it. A work item with none has
  an empty list.
- **A question's work item is the one its session held when it asked,** as the record
  keeps it: `src/record/event.ts`, `QuestionAskedDetails`. A question asked while the
  session held none is on no work item's page.
- **What it costs:** one reading of the project's questions for each Item answer. The
  reading goes over the project's events each time, as the sender's does every 5
  seconds. The answer is timed on a copy of the real record before and after.

**The section "Questions"**

- **Where:** after "Notes" and "Findings", which stand side by side, and before "Time".
- **With no question:** `No questions asked.`, muted, as "Defects caused" shows `No
  defects caused.`
- **Each question,** in the order of their numbers:
  - a line with its number, its session with a link to the Session page, and when it
    was asked, as the page writes a time: `Question 4 · session 41 · 7 Dec 14:02`;
  - its text in full, with its line breaks, escaped;
  - one line for what became of it, below.
- **What became of it:**
  - open: `Waits for you for 12 min.`
  - answered at the terminal: `Answered at the terminal after 3 min:` and the answer.
  - answered on Telegram: `Answered on Telegram after 3 min:` and the answer.
  - answered on the page, since AP-119: `Answered on the page after 3 min:` and the
    answer.
  - closed: `Closed after 12 min: session 41 asked again.`, `... handed off.` or `...
    was found dead.`
- **The answer is shown in full,** with its line breaks, escaped. An answer of one line
  stands on the line after the colon. A longer one stands under it.
- **A length of time** is written as the page writes one elsewhere, with `lengthText`:
  from when the question was asked to when it was answered or closed, and for an open
  question to the time of the answer, `asOf`.
- **The page is as of loading,** as every Item page: it does not update itself.

**Rules for every page**

- It only shows, it reads from the Item answer alone, and each session named links to
  its page. Nothing here is a figure, a rate or an estimate.

**The other docs**

- [The pages](pages.md), "4. Item", and [the API](api-and-mcp.md), the Item answer.

### You open a waiting question on the Activity page and answer it (AP-119)

Written on 2026-12-08, before the code, from the sample the human agreed that day,
[activity-questions-look.html](samples/activity-questions-look.html). "The Activity
page" above says what the human sees; this block says how.

**The record**

- **`where` gains `page`:** `QuestionAnsweredDetails` in `src/record/event.ts`, and so
  `AnswerPlace` in `src/record/questions.ts`.
- **`Questions.answerOnPage({ project, question, answer })`** records it as
  `answerOnTelegram` does: actor `api`, no session, no sign of life. It refuses what that
  refuses, in the same order and with the same lines, and records nothing for a
  question that is no longer open, answering with the question as it stands. The
  lead's failing tests are in `test/record/questions-on-page.test.ts`.
- **A session never answers on the page:** the page's answer names no session, so the
  rule that a session answers only its own question does not apply, as on Telegram.

**The address**

- **`POST /api/projects/{project}/questions/{number}/answer-on-page`,** body
  `{ "answer": "B" }`, another key ignored as at the answer address, answers `{ recorded, question }` as the answer
  address does. A project, a number or a body that does not fit is refused as at that
  address. The door's checks hold for it as for every address, `src/api/door-checks.ts`:
  a page on another host is refused, and a write must be JSON.

**Every reader of `where`, each in**

- `src/telegram/question-last-line.ts`: the message's last line `Answered on the page:
  B`, written as for Telegram, `quotedAnswer`. Until now every `where` that was not
  `terminal` read as Telegram.
- `src/mcp/answers.ts`, `QuestionAnswer`, and `src/pages/timeline-answer.ts`,
  `TimelineQuestionAnswer`: each writes the type out; each takes it from `AnswerPlace`
  instead, so the type check finds the next place. `src/telegram/question-answer.ts`
  takes it already.
- `src/mcp/answered-tool.ts`, `GIVEN_WHERE`: `page: "on the page"`, so the `answered`
  tool says `Question 4 was answered on the page already.`
- `src/pages/timeline-question-marks.ts`, `PLACES`: `answered on the page: B`.
- `.claude/skills/lead/wait-for-answer.py` and its copy in `templates/skills/lead/`:
  `PLACES` gains `"page": "on the page"`, and a place it does not know is written as
  the word itself, `answered page:`, so it never again takes an answer for unreadable.
  Until now `is_readable` swallows the `KeyError`, and the command asks again every 5
  seconds without end.
- **A waiting command started before its folder took in this change** still asks without
  end after an answer on the page: the session does not wake. The human then types the
  answer at the terminal, as the `/lead` skill says for any typing while a question
  waits. This lasts until each folder takes in the push; no other repository uses the
  skill yet.
- `docs/design/records.md`, the answered event's `where`, and `docs/design/api-and-mcp.md`,
  the REST list and the `answered` tool: `page` and the new address.
- `docs/design/pages.md`, "Rules for every page": a second exception to "Pages only
  show", answering a question on the Activity page.
- The feed, below. The Item page, AP-166, above. The Telegram page, AP-168, is not built.

**The Activity answer**

- **It gains `questions`:** the project's open questions, the one that waited longest
  first, each as `GET .../questions` gives it, which holds its options, with its work
  item's id and title when it has one. Whether it has a message on Telegram is not in
  it: the sender keeps that apart from the app, `src/main.ts`, `telegramTimerOf`.
- **A started work item gains `question`** when its holding session has an open
  question: `{ number, askedAt }`.
- **What it costs:** one more reading of the project's questions at each asking, every
  5 seconds for an open page. It is timed on a copy of the real record before and after.

**The page**

- **The openers:** the lane head's words on the timeline, `src/pages/timeline-lane.ts`,
  `#waits`, and the words `waits for you for 3 min` under "Held by", are buttons that
  carry the question's number. The time is the page's `lengthText` from `askedAt` to
  the answer's `asOf`.
- **The update every 5 seconds replaces `<main>` whole,** `src/pages/self-update.ts`. So
  the dialog stands outside `<main>`, the openers are found by one listener on the
  document, and the open questions' data comes with each `<main>`, as JSON in an
  element of its own: `<script type="application/json">`, with each `<` written as
  `\u003c` so that a text holding `</script>` cannot end it. An open dialog is not
  touched by an update.
- **An opener whose question is not in the newest data,** because the timeline was read
  at another moment or it was answered since, opens the dialog with `Question 63 is no
  longer open.` and no option.
- **An option line** is matched with `^\s*[A-Z]\.\s` on each line of the text, and a
  numbered line with `^\s*[0-9]+\.\s`. A numbered line is a question only with an
  option line under it before the next numbered line. Choices are kept by number and
  sorted as numbers, so 2 comes before 10. The text is shown escaped, line by line, as
  written.
- **A question with no option line in its text** has no box: the line `Answer at the
  terminal of session 48.` Until AP-307 a question with no options recorded had no box
  either.
- **Answering:** the page posts to the new address, with the same headers as the
  switch, `src/pages/telegram-switch-script.ts`, and a limit of 20 seconds as the
  switch has. Nothing here waits on Telegram, so the limit is only a ceiling. While it waits, a second click does nothing.
- **What the dialog says after:**
  - recorded: `Answered: B. Session 48 goes on with it.`
  - not recorded, answered: `It was answered already at the terminal: A.`, with `on
    Telegram` or `on the page` in its place.
  - not recorded, closed: `It was closed: session 48 asked again.`, `handed off.`, `was
    found dead.`, the three of `ClosedBecause` in `src/record/questions.ts`.
  - refused or no answer within 20 seconds: `The answer was not sent: ` and the reason
    the portal gave, or `the portal did not answer.` The options stay, to click again.

**The feed**

- **Four sentences,** from the `question-asked` and `question-answered` events, which
  the feed reads nowhere yet, `src/record/activity-feed.ts`. The question's first words
  are the first line with a character that is not white space, cut at 60 characters
  with `…`. An answer is shown whole on one line, its line breaks as spaces.
- **Each entry's `session` is the question's session,** for the asking and for every
  answer, so the feed's "Who" and the timeline read it as they read any entry. The
  sentences on Telegram and on the page still say no who: the feed's line for them
  shows no session in "Who".
- **The entries carry no `item`,** so a question never becomes the last thing that
  happened to a work item in "Work", and a work item's history keeps them out, as
  `src/record/work-items.ts` keeps `question-asked` out today.
- **The timeline's "what happened" row leaves them out,** `src/record/timeline.ts`,
  `LEFT_OUT_OF_HAPPENED`: its `?` and `↵` are drawn from the questions already.
- **They take room among the feed's 50 entries.** The sender's check that the feed has
  moved on, `src/telegram/project-pass.ts`, then reaches back over fewer minutes; the
  developer reads it and says whether a busy minute can skip a line on Telegram.
- **A question closed** by asking again, a handoff or a death gets no line: the event
  that closed it has its own line already.
- **Not sent to Telegram as lines:** the sender's list of what is sent stays as it is.

**Left out**

- Choosing the options from `options` in place of the text: a message with several
  questions has the one option `Z`. Since AP-307 the dialog reads the text alone.
- Saying in the dialog that the question can be answered on Telegram too: whether it
  has a message there is not in the Activity answer.
- A sign on the page that the answer reached the session: the session's lane shows it
  at work again.

