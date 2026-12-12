# A message from an agent

Design part 23. Not agreed yet: written on 2026-12-12, with AP-293, for the human to
judge. [The scope](../scope/scope.md), "Telegram", "Messages from an agent", says what it
is, and this doc says how it works. Nothing of it is built.

## Why

An agent reaches the human on Telegram in two ways today. A question waits for an
answer. The messages for what happens come from the record, and say nothing in an
agent's own words. So an agent cannot say "the page is ready to look at" or "the tests
failed, I am on it" to a human who is away from the terminal.

## What is new for the portal

- **One tool for agents:** `tell`. It stands beside `ask`: an agent asks the human, or
  tells the human.
- **Two addresses of the API:** one that records a message, and one that lists a
  project's messages.
- **One kind of event:** `message-sent`.
- **One more line that the portal sends to Telegram,** and the second that rings.
- **One more section on the Telegram page.**
- **Nothing new towards Telegram:** no new call to it, and nothing more is read from it.

## A message, from the agent to you

1. **The agent calls `tell`** with its message's text. The portal records it and answers
   with its number: `Recorded message 4.`
2. **The agent goes on with its work.** No command waits, and nothing wakes the session.
3. **The portal sends the message to your chat,** with a sound, within 5 seconds, while
   the project's switch is on and the portal is connected.
4. **The pages have it at once,** with the switch on or off: the Activity page's feed,
   and the Telegram page.

## The tool

- **`tell` takes the session and the text.** It answers with one line, `Recorded
  message N.`, the same with the switch on or off, so an agent needs to know nothing of
  the switch.
- **The text has 1 to 500 characters,** and a character that is not white space. Its
  line breaks are kept. A text that does not fit is refused with one line, as a
  question's is: `The message's text is empty: write the message.` and `The message's
  text is 501 characters long and the limit is 500: shorten it.`
- **The work item of a message** is the one its session holds when it tells, or none.
- **It is a doing of the session, as every tool call is:** it is a sign of life, and a
  session taken for dead comes back with it.
- **It closes no question.** A session that waits on a question can tell: only an
  answer, a new question, a handoff or a death closes a question, as
  [questions on Telegram](telegram-questions.md), "When a question is closed", says.
- **Only a session's main agent tells.** The `/lead` skill says so, as for `ask`.

## When an agent tells: the /lead skill

The skill gains a part "Telling the human", after "Asking the human". It is what keeps
the messages few:

- **Tell the human with `tell`** what they should know now and no question covers:
  something is ready for them to look at, work they wait for failed or is late, or
  something only they can clear stops one part of the work while you go on with another.
- **Not for what the portal says already:** a claim, a finish, a push and a handoff each
  have their own message. Not for progress either.
- **What you tell is at the terminal too,** in what you write there. Telegram is an
  extra way, never the only one.
- **One or two sentences in plain words.** A work item is named with what it is. A link
  to a page of the portal does not open on a phone: name the page.
- **Only the session's main agent tells.**

The skill's list of the portal's tools gains `tell`. The template under
`templates/skills/lead/` changes with it, so a repository that is set up again gets it.

## What is recorded

- **`message-sent`:** `message`, its number; `item`, the work item its session holds,
  absent when it holds none; and `text`. Its actor is the session.
- **Messages are numbered within a project, from 1,** as questions are, and apart from
  them.
- **With the switch on or off,** and with or without a connection.
- **Whether a message reached Telegram is not recorded.** The portal keeps what it sent
  outside the record, for an hour, as for every line it sends.

## The API

- **`POST /projects/{project}/messages`** takes `{ session, text }` and answers
  `{ message }`, the number. Its checks and their order are those of the address that
  asks a question: the sign of life with its refusals first, then the text's fit.
- **`GET /projects/{project}/messages`** answers `{ messages }`: every message of the
  project in the order of their numbers, each with its number, its session and the
  session's name when it has one, its work item with the title, its text and when it was
  sent.
- **The feed of the Activity answer gains an entry for each message,** with its session,
  its number, its work item with the title, and its text.
- **`GET /api/telegram` gains each project's messages:** the 50 newest, and how many
  there are.
- **The page of pages and API lists the two new addresses,** and its counts go up by
  two.

## The pages

**The Activity page's feed**

- **One line for each message,** with its session in "Who": `told you: The first help
  page is ready to look at.` With a work item: `told you, on AP-288 (A link "Help" on
  every page, and the first help page): The first help page is ready to look at.`
- **The text is whole, on one line,** its line breaks as spaces, as an answer to a
  question is shown.
- **It is not the last thing that happened to its work item** in "Work", and the work
  item's history leaves it out, as both leave a question out.
- **The timeline's row of what happened leaves it out.**

**The Telegram page**

- **A section "Messages from agents",** after "Questions". One part for each project
  that has a message, headed with the project.
- **The 50 newest, newest first.** Each has its number, its session, its work item, when
  it was sent, and its text in full with its line breaks.
- **With more than 50,** one line says how many older ones there are, and that the API
  has them all, as for the questions.

## On Telegram

- **The message:**

  ```
  AP · Agents Portal

  Session 86 · help pages build
  💬 told you, on AP-288 (A link "Help" on every page, and the first help page)
  ┃ The first help page is ready to look at, under "Help" on the portal.
  ```

  The first two lines are those of every message for what happens, in
  [the look the human chose](telegram-formatting.md). The line with the mark 💬 is the
  feed's sentence without the text, and the text stands under it as a quote, whole.
  With no work item the line reads `💬 told you`.
- **It is sent by the sender of the messages for what happens:** `message-sent` joins
  its list of what is sent. So everything that holds for those lines holds for it: it
  goes within 5 seconds, things that happen close together arrive as one message, a
  line that could not be sent is tried again, and one more than an hour old is not sent.
- **It rings,** as a session found dead does. A message that carries one rings as a
  whole.
- **A message told while the switch was off is not sent when the switch is turned on.**
  A question that waits is sent then, because it still waits. A message was for the
  moment it was told in, and the pages have it.
- **A reply to it on Telegram reaches no agent.** The bot says `Reply to the message of
  the question you answer.`, as it does today for a reply to any message that is no
  question's, and nothing is recorded.
- **What leaves the machine:** the message's text, beside what leaves it today.

## What it costs

- **The agents:** one tool call for each message, and the tool's description in every
  session's context, with the skill's new part.
- **The portal:** one event for each message. The sender reads the feed as before.
- **A repository:** the `/lead` skill changes, so a repository set up before is set up
  again to get the new part. Until then its agents can call the tool, and the skill does
  not tell them when.
- **No new dependency.**

## What changes in the other docs when it is built

- **[Records](records.md):** the kind of event `message-sent`.
- **[The API and the MCP tools](api-and-mcp.md):** the tool `tell`, the two addresses,
  the event, and what `activity` and `GET /api/telegram` answer.
- **[The pages](pages.md):** the feed's sentence, and the Telegram page's section.
- **[Telegram](telegram.md):** the list of what is sent, and which lines ring.
- **[How the Telegram messages look](telegram-formatting.md):** the mark 💬 and the
  quote.
- **[The Telegram page](telegram-page.md):** the section "Messages from agents".
- **[The capture](capture.md)** and the two copies of the `/lead` skill: the tool and
  the part "Telling the human".
- **The help pages:** the help page "Telegram", which is not built yet, says it when it
  is written.

## The work items

Each changes the docs it touches. They are created when this design is agreed.

| Work item | What it gives |
| --- | --- |
| An agent tells you something, and it reaches your Telegram chat | The tool `tell`, the event, the two addresses, the feed's line, the message on Telegram with its sound, and the `/lead` skill's part. Checked with a real session that tells, on a second portal. |
| The Telegram page lists the messages from agents | What `GET /api/telegram` gains, and the section "Messages from agents". |

## Left out

- **A reply that reaches the agent.** The scope has it under "Later", as new work given
  to an agent from Telegram.
- **A limit on how many messages a session sends.** The skill's part keeps them few, and
  the Telegram page shows every message with its session, so a session that sends too
  many is seen.
- **A message without a sound, and choosing which messages ring.** The scope has
  "Choosing which messages Telegram gets" under "Later".
- **Saying on a page whether a message reached Telegram.** The portal does not record
  it.
- **The message on the Item page and in the timeline.** The feed and the Telegram page
  have it first.
- **A message from a sub-agent.**
- **Pictures and files.**
