# Design: the Telegram page, and every question recorded

Status: agreed on 2026-12-07. Nothing of it is built.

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

**The section "Questions waiting for you"**

- **Where:** first on the page, under the head and above "Work". It is the only thing
  on the page that waits on you.
- **Each open question of the project,** the one that has waited longest first:
  - one line with its number, its session, its work item with the title, and how long
    it has waited: `Question 4 · session 41, on AP-161 (A Telegram page, and every
    question recorded) · waits for 12 min`. "on ..." is left out when the session
    holds no work item;
  - its text in full, as the agent wrote it, with its line breaks. The options are in
    that text. The labels of the buttons are not shown apart;
  - one line that says where to answer: `Answer at the terminal of session 41, or on
    Telegram.` The last four words are there only while the question has a message on
    Telegram with its buttons.
- **With no open question** the section is one line: `No question waits for you.`
- **It updates with the page,** every 5 seconds.

**The section "Work"**

- **A work item whose session has an open question says so** under "Held by": `waits
  for you for 12 min`, with a link to the question in the section above.
- **A question of a session that holds no work item** is in the section above alone.

**The Telegram line**

- **It links to the Telegram page.** Everything else about it stays.

**The feed**

Three sentences, each with the question's number and first words:

- `session 41 asked question 4: Questions on the Activity page, and a Telegram…`
- `session 41 was given the answer to question 4 at the terminal: z`
- `question 4 of session 41 was answered on Telegram: Z`, which has no who, as a push
  has none: the record knows no human.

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

- **One page for the whole portal,** at `/telegram`. It is the first page that is not
  a page of one project.
- **Reached from** the Telegram line of every Activity page, and from the Projects page
  when that is built.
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

- **Those that wait first,** each as on the Activity page: its line, its text in full
  and where to answer.
- **Then the 50 newest of the others,** newest first. Each is one line with its number,
  its session, its work item, when it was asked and its first words, and under it what
  became of it, in the words of the Item page. Its text in full opens under the line.
- **With more than 50,** one line says how many older ones there are, and that the
  API has them all.

**What it changes**

- **The switch, and nothing else.** A question is answered at the terminal or on
  Telegram.

## The API

- **`POST /projects/{project}/questions`** always records, but for the refusals above.
  Its answer no longer has a reason for not recording.
- **The Activity answer gains `questions`:** the project's open questions, each with
  its number, session, work item with the title, text, time asked, and whether it has
  a message on Telegram with its buttons.
- **A started work item in the Activity answer gains its session's open question:** the
  number and the time asked.
- **`GET /api/telegram`,** new, is what the Telegram page shows: the connection, and
  for each project its switch, what is kept of not reaching Telegram, and its
  questions.
- **The Item answer gains the work item's questions.**
- **The feed gains the three sentences.**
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

1. **AP-164, every question is recorded, with Telegram on or off:** the record's rule for
   closing, `ask` and its address, and the `/lead` skill.
2. **AP-165, a turn of the switch keeps the questions that wait:** the message at a turn off, the
   questions sent at a turn on, and a tap or a reply with the switch off. It comes after
   AP-118, a tap or a reply on Telegram answers an agent's question, which changes the
   same code.
3. **AP-119, the Activity page shows the questions that wait for you:** the section, the
   line in "Work" and the feed's three sentences. Its description on the portal was
   changed to this.
4. **AP-166, a work item's page shows its questions with their answers.** It was a
   part of AP-119.
5. **AP-167, one answer of the API says how Telegram stands:** `GET /api/telegram`, and the reason kept.
6. **AP-168, the Telegram page,** with the link to it from the Telegram line of every
   Activity page.

## Left out

- **Answering on a page.** The scope has it under "Later".
- **The messages for what happens,** on the Telegram page. The Activity page's feed has
  what happened.
- **A message that Telegram refused.** It counts as reached, as today, and the log has
  it.
- **Whether reading from Telegram works.** AP-118 builds the reading and logs its
  failures. The page can gain it once that is built.
- **When the portal was connected.** Nothing keeps it.
- **A page that updates itself.** The Telegram page is as of loading.
- **More than the 50 newest answered questions** on the page. The API has them all.
