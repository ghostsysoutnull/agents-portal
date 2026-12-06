# Questions and answers on Telegram

Design part 11. Agreed on 2026-12-06. It is step 2 of Telegram: the [scope](../scope/scope.md),
"Telegram", "Questions", says what it is, and this doc says how it works. Step 1,
[connecting, the switch and the messages](telegram.md), is built. The menu is step 3
and is not designed yet.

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

1. **The agent writes its question at the terminal, as plain text, as today.**
2. **It calls `ask`** with the same text, and with the options when the question has
   lettered ones. The portal records the question and answers with its number.
3. **The agent starts the waiting command in the background,** with that number, and
   ends its turn. The session now waits at the terminal, as today.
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
  label such as "A" or "Z". It answers with the question's number.
- **With the switch off, or the portal not connected,** `ask` records nothing and says
  so in one line: the agent asks at the terminal alone. It is not an error, so an agent
  calls `ask` for every question and needs to know nothing of the switch.
- **The work item of a question** is the one its session holds when it asks, or none.
- **A session has one open question.** When it asks again, the question before is
  closed.
- **`answered`** takes the session, the question's number and the answer you typed at
  the terminal.
- **The answer that reaches the portal first holds.** `answered` for a question that
  was answered on Telegram a moment before changes nothing, and tells the agent the
  answer that holds. The agent then tells you, and asks again if the two differ.
- **Only a session's main agent asks.** A sub-agent has no terminal to ask at.

## The options, and a message with several questions

- **One question with lettered options:** the agent gives its letters as the options,
  and each is a button.
- **Several numbered questions in one message,** as this project's agents ask them:
  buttons cannot carry an answer such as "1a 2b". The agent gives the one option "Z"
  when the message ends with an option Z, and no option otherwise. The rest is typed.
- **The `/lead` skill says both.**

## The waiting command

- **It is one small script,** which setting up a repository puts beside the `/lead`
  skill. It takes the question's number and nothing else, and checks that it is a
  number. It asks the portal's waiting address, which the portal holds open.
- **When the question is closed it prints one line and ends:** the question's number
  and first words, and then `Answered on Telegram: B`, or why it was closed.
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

  with one button for each option, below it. The line "on ..." is left out when the
  session holds no work item. A text of more than 3,500 characters is cut, and its
  last line says that the terminal has the rest.
- **A tap on a button** answers with the button's label. The portal tells Telegram that
  it took the tap, so that the phone stops showing it as loading.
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
  open, however old it is.
- **Three more calls to Telegram,** beside the three of step 1: reading what was
  written to the bot, answering a tap, and changing a message.

## Reading from Telegram

- **One call is held open,** for up to 50 seconds at a time, one after another. It
  runs only while the portal is connected and at least one project's switch is on.
  With every switch off the portal reads nothing from Telegram.
- **Nothing is handled twice.** The portal keeps the number of the last thing it
  handled, beside the record with what was sent. After a restart, what it handled
  before is dropped without a word.
- **Telegram keeps what was not read for 24 hours.** A tap or a reply made while the
  portal was down for longer is lost, and the question stays open.
- **Telegram allows one reader for a bot.** So `connect`, which reads too, changes:
  with a connection in place it no longer offers to replace it. It says to run
  `disconnect` first. After `disconnect` the portal's last call can stay open for up
  to 50 seconds, and `connect` waits for it to end.
- **Another program that reads the same bot** makes Telegram refuse the portal's call.
  The portal logs that once and tries again every 5 seconds.

## When a question is closed

A question is open from `ask` until the first of these:

- **It is answered,** on Telegram or with `answered`.
- **Its session does anything else on the portal:** it asks again, claims, finishes,
  records a finding, hands off. The session went on, so it has its answer, though the
  agent did not say which. The script's own asking does not count.
- **Its session is found dead.** A session that waits is not: its script keeps it
  alive. A session that was closed is, 30 minutes after its script stopped.
- **The project's switch is turned off.** The message on Telegram says to answer at
  the terminal, and the script ends and says so.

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
- **Only while the switch is on,** as the scope says.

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
- **Answering on the Activity page.** The page lists the questions; the answer is
  typed at the terminal or on Telegram.
- **Pictures, voice and files** sent to the bot. They are ignored.
- **A time limit on a question.**
