# A message from an agent

Design part 23. Agreed on 2026-12-12, with AP-293. [The scope](../scope/scope.md),
"Telegram", "Messages from an agent", says what it is, and this doc says how it works.
AP-294 built the tool `tell`, the event, the two addresses, the feed's line, the message
on Telegram and the `/lead` skill's part. The Telegram page's section is not built yet,
and neither is the Telegram page: "The work items" below has what comes first.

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
- **One more section on the Telegram page,** once that page is built: it is designed in
  [part 13](telegram-page.md) and not built yet.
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
  `{ message }`, the message with its number. Its checks and their order are those of
  the address that asks a question: the sign of life with its refusals first, then the
  text's fit.
- **`GET /projects/{project}/messages`** answers `{ messages }`: every message of the
  project in the order of their numbers, each with its number, its session and the
  session's name when it has one, its work item with the title, its text and when it was
  sent.
- **The feed of the Activity answer gains an entry for each message,** with its session,
  its number, its work item with the title, and its text.
- **`GET /api/telegram` gains each project's messages:** the 50 newest, and how many
  there are. That address is not built yet: AP-167 adds it.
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
- **The two copies of the `/lead` skill:** the tool and the part "Telling the human".
- **The help pages:** the help page "Telegram", which is not built yet, says it when it
  is written.

## The work items

Each changes the docs it touches.

| Work item | What it gives |
| --- | --- |
| AP-294, an agent tells you something, and it reaches your Telegram chat | The tool `tell`, the event, the two addresses, the feed's line, the message on Telegram with its sound, and the `/lead` skill's part. Checked with a real session that tells, on a second portal. |
| AP-295, the Telegram page lists the messages from agents | What `GET /api/telegram` gains, and the section "Messages from agents". Before it come AP-167, the answer of the API that says how Telegram stands, and AP-168, the Telegram page: neither is built. Corrected on 2026-12-12: the design was agreed as if the page were there. |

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

## The rules in full

### An agent tells you something, and it reaches your Telegram chat (AP-294)

What the sections above leave open, settled by the lead before the build. Each fact
about the portal as it is today names where it was read.

**The record**

- **The kind of event `message-sent`** has `message`, the number; `item`, the id of the
  work item its session holds, absent when it holds none; and `text`. Its actor is the
  session. The work item is found as a question's is, `src/record/questions.ts`,
  `#findHeldBy`.
- **The number is the count of the project's `message-sent` plus one,** as a question's
  is the count of its `question-asked` plus one.
- **The checks, in this order,** each refused with nothing added: the project is known;
  the session is the project's and has not handed off, as `ask` requires with
  `requireNotEnded`; the text has a character that is not white space; the text has at
  most 500 characters, counted as JavaScript counts a string's length.
- **The two lines** are `The message's text is empty: write the message.` and `The
  message's text is 501 characters long and the limit is 500: shorten it.`
- **The text is kept as given,** with its line breaks and the spaces at its edges, as a
  question's is.
- **A message has** its number, its session, its work item when it has one, its text and
  the time it was told at, which is its event's time.
- **A work item's history leaves the event out,** as it leaves `question-asked` out:
  `src/record/work-items.ts`, `KINDS_NOT_IN_HISTORY`. The same list keeps it out of a
  retrospective's history, as it keeps a question out.
- **Nothing else reads it:** it closes no question, since
  `src/record/question-reading.ts` closes one only at its session's next
  `question-asked`, at a handoff and at a death; and it is not the human speaking,
  `src/record/human-spoke-reading.ts`.
- **The lead's failing tests** are in `test/record/messages.test.ts`. They fix the
  record's names: `record.messages.tell`, `record.messages.getAll`, the fields `number`,
  `session`, `item`, `text` and `toldAt`, and `MessageDoesNotFitError`.

**The API**

- **`POST /projects/{project}/messages`** takes `{ session, text }`, a whole number from
  1 and a string. A body that does not fit those types is refused with 400 before the
  sign of life, as at the address that asks a question. Then comes the sign of life with
  its refusals, then the record's checks. It answers with the status of the address that
  asks, and `{ message }`: the message as the record has it, with `number`, `session`,
  `item` as the work item's id when it has one, `text` and `toldAt`. The address that
  asks answers the record's question in the same way, `src/api/question-addresses.ts`.
- **A text that does not fit** is refused with the status a question's text is refused
  with: `src/api/refusals.ts` has `QuestionDoesNotFitError` as `INPUT_DOES_NOT_FIT`.
- **`GET /projects/{project}/messages`** answers `{ messages }`, in the order of their
  numbers. Each has `number`, `session`, `sessionName` when the session has a name,
  `item` as `{ id, title }` when it has one, `text` and `toldAt`. The work item's title
  is the one it has now.
- **The page of pages and API** lists both, in the group that has the questions'
  addresses, and its count of the API's addresses goes from 74 to 76.

**The tool**

- **`tell` takes `session` and `text`.** Its description: `Tell the human something
  that needs no answer: it is recorded, shown on the pages, and reaches the human on
  Telegram while Telegram is on. Write it at the terminal too.`
- **It answers `Recorded message N.`** A refusal is the address's line, as for every
  tool, and a session that came back gets the line that says so first, as every tool
  gives it.

**The feed**

- **One entry for each message,** `what` set to `message-sent`, with the session and its
  name as every entry of a session has them, the message's number, its text, and its
  work item's id and title when it has one.
- **The sentence** is `told you: <text>`, and with a work item `told you, on AP-288
  (<title>): <text>`. The text is whole on one line, its line breaks as spaces, made as
  the feed's line of an answer is made.
- **The mark on the Activity page** is the word `message` in amber, as a question's mark
  is `question` in amber, `src/pages/marks.ts`: both are for the human. The human chose
  no mark; this one is the lead's.
- **The entry carries its work item as `item`,** as every entry of a work item does, so
  it gets the title the work item has now and the feed's line shows the work item's
  place, as for a claim. A question's entry carries none, `src/record/activity-feed.ts`.
- **It is not the last thing that happened to its work item** in "Work": the pick of
  the last thing, `getWithLastOf` in `src/record/activity-feed.ts`, leaves the kind out.
- **The message's number is under the key `messageNumber`,** not `message`, which a
  commit's entry has for its message, `src/record/activity-feed.ts`.
- **The timeline's row of what happened leaves it out:** `src/record/timeline.ts`,
  `LEFT_OUT_OF_HAPPENED`.
- **It takes room among the feed's 50 entries,** as every entry does.

**On Telegram**

- **`message-sent` gains the mark 💬** in `src/telegram/telegram-lines.ts`, `MARKS`,
  which makes it a kind that is sent: `isSentKind` reads that list.
- **Its line** is the mark, then `told you, on AP-288 (<title>)` with the id in
  monospace as on every line that names a work item, or `told you` with no work item.
- **Under it the text as a quote that is open,** `blockquote`, and not the quote that
  opens on a tap, which a finish's first line has: Telegram folds that one once it is
  long. The text is whole, with its line breaks: the cut at 300 characters that a line
  and a finish's quote have does not apply to it. The white space at its edges is left
  out on Telegram, so that the quote does not end in any; the record keeps it. The line and the quote take a path of
  their own in `src/telegram/telegram-lines.ts`, as a finish's quote does.
- **It rings.** `src/telegram/project-pass.ts` has one kind that rings,
  `session-found-dead`; `message-sent` is the second.
- **Two messages of one session at one time are two lines.** The sender tells entries
  apart by their time, kind, session, work item and count, `keyOf` in
  `src/telegram/project-pass.ts`, and compares whole keys with those it kept. So the
  key keeps its five parts for every kind: for a message the last part, where a push
  has its count of commits, is the message's number. A key with one part more would
  send again, after the update, every line sent in the hour before it.
- **A message told with the switch off is not sent at a turn on,** by the sender's rule
  as it is: it sends what is later than the time the switch is on since, `#start`.
- **A message more than one hour old at the pass is not sent,** and the line that says
  some things were not sent comes, by the sender's rule as it is.
- **A reply to it** gets the bot's line `Reply to the message of the question you
  answer.`, as [questions on Telegram](telegram-questions.md), "A tap or a reply on
  Telegram answers the question (AP-118)", has it for a reply to another message.
  Nothing changes there.

**The /lead skill**

Both copies, `.claude/skills/lead/SKILL.md` and `templates/skills/lead/SKILL.md`, gain
`tell` in the list of the portal's tools, after `answered`, and this part after "Asking
the human":

```
## Telling the human

- **Tell the human with `tell`** what they should know now and no question covers:
  something is ready for them to look at, work they wait for failed or is late, or
  something only they can clear stops one part of the work while you go on with
  another. Pass one or two sentences as `text`, in plain words.
- **Not for what the portal says already:** a claim, a finish, a push and a handoff
  each reach the human by themselves. Not for progress either.
- **Say it at the terminal too,** in what you write there: the human may never read
  Telegram.
- **Name a page of the portal, do not link to it:** a link to this machine does not
  open on a phone.
- **Only the session's main agent tells.**
```
