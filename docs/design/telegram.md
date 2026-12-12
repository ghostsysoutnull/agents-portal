# Design: Telegram

Status: agreed on 2026-12-06, and built. It holds the first of the three steps:
connecting, the switch and the messages for what happens. Questions and answers, the
second step, have a doc of their own, [part 11](telegram-questions.md). The menu is
not designed yet.

Part 10 of the design. It says how the portal reaches the human on Telegram, for
"Telegram" in the [scope](../scope/scope.md) and principle 11 of the
[vision](../vision/vision.md). It builds on [the records](records.md),
[the API and MCP surface](api-and-mcp.md) and [the pages](pages.md), and adds to each of
them.

## What is new for the portal

Until now the portal called nothing outside the machine, ran nothing on a timer, kept no
secret, and no page changed anything. This step changes all four, and each is kept as
small as it can be:

- **One outgoing call:** to Telegram's servers, to send a message. Nothing calls in. The
  portal still listens on this machine only.
- **One timer:** every 5 seconds. It reads the projects only while the portal is
  connected to Telegram.
- **One secret:** the bot's key. It is kept in a file beside the record, never in the
  record, because nothing recorded can be erased.
- **One control on a page:** the switch.

## Connecting the portal to Telegram

Done once, by the human, with one command.

1. **The human makes a bot on Telegram,** with BotFather, Telegram's own bot for making
   bots. Telegram gives the bot a key.
2. **The human runs `bash tools/telegram.sh connect`** from any folder, and pastes
   the key when asked. The script checks the key with Telegram and shows the bot's user
   name.
3. **The script asks the human to send the bot any message,** shows the name of the
   account that wrote, and asks whether that is them. On yes, that chat is the one the
   portal talks to.
4. **The script sends "The Agents Portal is connected." to that chat.** Since AP-106,
   the button on the Activity page, the script also prints where the switch is.

- **What is kept:** the key and the chat, in
  `~/.local/share/agents-portal/portal.telegram.json`, readable by the human's user
  only. No folder of code holds it. The file is named after the record's
  file and sits beside it, so a second portal run to try things out, which has a record
  file of its own, has no connection and sends nothing.
- **What is never kept anywhere else:** the key is in no event, no answer of the API,
  no page and no log line.
- **`bash tools/telegram.sh disconnect`** removes the file. Every project's switch then
  reads "not connected" and nothing is sent.
- **`bash tools/telegram.sh status`** says whether the portal is connected, and to which
  bot.
- **The portal reads the file when it needs it,** so connecting needs no restart.
- **One chat, with one human.** A group is not supported.

## The switch

- **Where:** at the top of a project's Activity page, one line: "Telegram: off" or
  "Telegram: on", with a button that turns it. Since AP-110 it reads "Telegram: on,
  not reached since 14:02:07" while the last try to send failed.
- **Not connected:** the line reads "Telegram: not connected", with the command that
  connects, and has no button. A switch that is on when the connection goes keeps its
  button: the line reads "Telegram: on, but not connected", and it can be turned off.
- **What turning it does:** the page sends the change to the portal, and the portal
  records it. A project with no such record is off.
- **Turned on:** Telegram gets "Telegram is on for AP, Agents Portal." Only what happens
  from that moment on is sent. Nothing older is.
- **Turned off:** Telegram gets "Telegram is off for AP, Agents Portal." as its last
  message.
- **The feed has a line for each turn,** after who made it: "switched Telegram on" and
  "switched Telegram off". A turn made on the page reads "an API caller switched
  Telegram on": the record knows sessions and callers, and no human.
- **An agent can turn it too,** through the API, as the vision's principle 9 asks. The
  address is `POST /projects/{project}/telegram`, with `on` as true or false.
- **Turning it to what it is already adds no turn to the record** and sends nothing.

## The messages for what happens

**Which things are sent**

| What happened | Sent |
| --- | --- |
| A session took the lead, handed off, was found dead or came back | yes |
| A work item was claimed or finished | yes |
| A defect was filed | yes |
| Commits were pushed | yes |
| A slice was closed | yes, once closing a slice is built. Until then there is no such line. |
| A session told the human something, since AP-294 | yes, with its text: [a message from an agent](agent-messages.md) |
| Everything else the feed lists | no |

**What a message reads**

The sentence is the feed's own, so Telegram and the Activity page say the same thing in
the same words. Before it stand the project and who did it:

```
AP · session 21 claimed AP-104 (The design of the Telegram switch)
AP · session 21 finished AP-103 (The vision and the scope say what the portal does on Telegram)
   The vision and the scope now say what the portal does on Telegram, and the human agreed both.
AP · 1 commit was pushed to origin/main
AP · session 19 was found dead
```

- **A finish carries the first line of its closing note,** and a handoff the first entry
  of its "done".
- **No link to the portal's pages.** The portal answers on this machine only, so a link
  would not open on a phone.
- **Things that happen close together arrive as one message,** one line each, so that a
  finish, its push and the next claim do not ring three times.
- **They arrive without a sound.** A session found dead is the exception, and since
  AP-294 a message from an agent is a second one. Questions,
  when they are built, will ring.

**How they are sent**

- **Every 5 seconds, while it is connected, the portal reads the feed of each project,** as
  the Activity page does, and sends the lines that are new. The feed is read, and not
  the single events, because "found dead" is no event: it is worked out from silence.
- **The portal remembers what it sent for each project,** outside the record. A restart
  sends nothing twice.
- **When Telegram cannot be reached,** the portal tries again at each turn of the timer.
  What is less than one hour old is then sent late, in order. What is older is not sent,
  and one line says so: "Some things that happened were not sent. The Activity page has
  them." The same line comes when more happened than the feed's 50 lines still hold.
- **A message that Telegram refuses** is written to the portal's log and left out. The
  next ones are still sent.
- **The Activity page says so** when the last try failed: "Telegram: on, not reached
  since 14:02:07". This is AP-110, a work item of its own, after AP-107, the messages.

## What it costs

- **The agents:** nothing. No tool, no skill and no briefing changes in this step.
- **The portal:** while it is connected, one read of each project's feed every 5
  seconds. It is the read an open Activity page already makes.
- **No new dependency.** Node sends the message itself.

## What changes in the other docs when it is built

- [The records](records.md): one new kind of event, for a turn of the switch.
- [The API](api-and-mcp.md): the address of the switch, and the Activity answer says
  whether Telegram is connected and on, and, with the messages, whether it was reached.
- [The pages](pages.md): the switch on the Activity page, and its two lines in the feed.
- [Running the portal](../running/running.md): the three commands of
  `tools/telegram.sh`.

## The work items

Three when this was agreed, each of 15 to 25 minutes, in this order. They are made on the portal, with their
epic and their slice, once this design is agreed.

1. **Connecting:** the three commands, the file, and the code that reads it.
2. **The switch:** its record, its address, its lines in the feed, and the switch on the
   Activity page. It was split in two when it was built: AP-108, the record and the
   address, and AP-106, the page.
3. **The messages:** the timer, the list of what is sent, the words, and what happens
   when Telegram cannot be reached.

## Left out

- **Questions and answers, and the menu.** They are the next two steps.
- **Reading anything from Telegram** while the portal runs. In this step only the
  `connect` command reads from it, and only while it waits for the human's message.
- **Choosing which messages are sent.** The scope has it under "Later".

## The rules in full

One block for each work item, written when it is built.

### Connecting (AP-105)

Settled on 2026-12-06. A reviewer checked it on the same day, before any code, and its
19 faults are corrected here. Three rules were added after the review of the code: a
file that cannot be opened, one that cannot be written, and typing ahead at a terminal. AP-105 gives the portal the file that holds the
connection, the three calls to Telegram it needs, and the three commands. Nothing in the
running portal uses them yet: the switch does, with AP-108.

**One setting**

- **`TELEGRAM_API_URL`** says where Telegram is reached. It is not needed, and without
  it Telegram is reached at `https://api.telegram.org`. The portal and the commands both
  read it.
- **It takes an address that `new URL` can read, that starts with `http://` or
  `https://`, and that names a host.** Anything else, the empty text and `http://`
  alone included, is refused when the portal or a command starts, as a wrong `PORT` is,
  with `TELEGRAM_API_URL takes an address that starts with http:// or https://`.
- **Every "/" at its end is taken off.**
- **Every test names an address of its own in it,** a stand-in for Telegram that the
  test starts. No test reaches the real Telegram.

**The file**

- **Where:** beside the record's file, `DATABASE_FILE`, and named after it: the record
  file's name with what follows its last dot replaced by `telegram.json`, or with
  `.telegram.json` added when the name has no dot. For the real record that is
  `~/.local/share/agents-portal/portal.telegram.json`. For `/tmp/trial.sqlite` it is `/tmp/trial.telegram.json`.
- **What it holds:** one JSON object with four keys, all needed. `token` is the bot's
  key, a text of at least one character. `chat` is the chat's number at Telegram, a
  whole number. `bot` is the bot's user name, without the "@". `account` is the human's
  account as the command showed it. `bot` and `account` are texts of at least one
  character.
- **How it is written:** its folder is made when it is missing, with the folders above
  it. The text is written to a file of the same name with `.new` added, made with mode
  600 before anything is written into it, and that file is then renamed to the real
  name. So no half-written file is read, and only the human's user can read it. A
  `.new` file left by a crash is never read, and the next write replaces it.
- **Reading it gives one of three:** the connection, when the file is as above;
  "not connected", when there is no file; "cannot be read", with a reason, when there
  is a file that is not as above. Keys beyond the four are ignored.
- **The reason is one of these fixed texts,** and never the words of the JSON reader,
  which quote the file: `cannot be opened`, when something is at the file's path and
  reading it fails, as with a folder there or a file the user may not read;
  `is not JSON`, `is not a JSON object`, `lacks <key>`, and `has a wrong <key>` for a
  key of the wrong type or an empty text. With several keys
  at fault, the first in the order `token`, `chat`, `bot`, `account` is named.
- **It is read anew each time it is needed.** Nothing keeps it in memory.
- **No reason holds the key,** and neither does any line a command prints or the
  portal logs.

**The three calls to Telegram**

Since AP-117 there are four: `editMessageText` too, with a `sendMessage` that carries
buttons, for the questions: [questions on Telegram](telegram-questions.md), "The question
reaches your Telegram chat (AP-117)". Since AP-118 there are five: `answerCallbackQuery`
too, and the running portal calls `getUpdates` to read the answers, each entry of its
answer read alone, with a call held for 50 seconds that a stop of the portal ends at
once: the same doc, "A tap or a reply on Telegram answers the question (AP-118)".

Each is `POST {TELEGRAM_API_URL}/bot{token}/{method}` with a JSON body: `getMe`,
`getUpdates` and `sendMessage`. Each ends in one of three ways:

- **Answered:** Telegram's answer has `ok` true. The call gives its `result`.
- **Refused:** Telegram's answer has `ok` false. The call gives its `error_code`, a
  number, and its `description`, a text.
- **Not reached:** the connection failed, no answer came in time, or the answer was not
  JSON with `ok` as true or false. In time is 10 seconds, and for `getUpdates` 10
  seconds more than the `timeout` it asked Telegram to wait.
- **The address of a call holds the key.** So "not reached" carries no text of the
  error that was thrown, and no error and no log line holds the address. Since AP-111
  it carries a reason in fixed words, with a checked code, and how long the call took.

**All three commands**

- **Node reads the key from the terminal itself.** `tools/telegram.sh` hands on the
  command's name and nothing else. The key never passes through an argument or the
  environment, where other programs of the machine could see it.
- **What a command refuses, in this order,** each with status 1 and on the error
  output:
  1. No command, or one it does not know: it prints how it is used.
  2. The real record out of reach, as `tools/start-portal.sh` refuses it, with
     `DATABASE_FILE` not set: with no service's folder yet, `FAILED: there is no
     service's folder at <the folder> yet; make it with: bash tools/portal-service.sh
     install`; with the record still in the main folder's `data/`, `FAILED: the record
     is still in <the main folder>/data; move it with: bash tools/portal-service.sh
     install`.
  3. A wrong setting: `FAILED: ` and the setting's line. The settings are read as the
     portal reads them, so a wrong `PORT` stops a command too, and so does a
     `DATABASE_FILE` that names the real record from the code of any folder but the one
     `service-folder` names: `FAILED: DATABASE_FILE names the real record, which only
     the code of the service's folder opens; leave DATABASE_FILE unset for the real
     portal, or name a file of your own`, or, with no `service-folder`, `FAILED:
     DATABASE_FILE names the real record, but <its path> does not say which folder's
     code opens it; run: bash tools/portal-service.sh install`.
- **Every other line is printed word for word as given below,** with nothing before
  it. A line that ends a command with status 1 goes to the error output. Every other
  line, a question included, goes to the output.
- **An answer to a question** has the spaces and line ends around it taken off. It is
  "yes" when `y` or `Y` is left, and "no" for anything else, nothing included.
- **When the input ends before an answer,** as with nothing piped in, a question is
  answered with "no", and the key is taken as not given.
- **At a terminal, what was typed before a question was shown is dropped.** Enter
  pressed while `connect` waits for a message answers nothing. Input that is piped in
  is kept, line by line, for the questions in their order.

**`connect`**

It goes through these steps in order. A step that ends the command names its status.
"Nothing was changed" means the file is as it was before the command: not there, or the
same bytes.

1. **Already connected?** When the file gives a connection, it prints `The portal is
   connected to @<bot>, in the chat with <account>.`, then `To connect again, run
   disconnect first.` on the error output, changes nothing, and ends with status 1.
   Telegram allows one reader for a bot, and the portal reads it while it is connected.
   A file that cannot be read is not asked about: it goes on. Until AP-118 it asked
   `Replace it? [y/N] ` instead.
2. **The key.** It asks `The bot's key: ` and reads one line. At a terminal the line is
   not shown while it is typed. Spaces and line ends around it are taken off, because a
   pasted key often has them. When nothing is left: `No key was given. Nothing was
   changed.`, status 1.
3. **Is the key known?** It calls `getMe`. Refused with `error_code` 401 or 404:
   `Telegram does not know this key. Nothing was changed.`, status 1. Refused with
   another code: `Telegram refused: <description>. Nothing was changed.`, status 1. Not
   reached: `Telegram could not be reached. Nothing was changed.`, status 1. Answered:
   `The bot is @<username>.`, with the `username` of the answer.
4. **What was written to the bot before is left out.** It calls `getUpdates` with
   `offset` -1 and `timeout` 0. When the answer holds an update, the next call has
   `offset` as its `update_id` plus 1. When it holds none, the next call has no
   `offset`. Refused with `error_code` 409: `Another program is reading this bot's
   messages. Nothing was changed.`, status 1. Refused with another code: `Telegram
   refused: <description>. Nothing was changed.`, status 1. Not reached: the line of
   step 3, status 1.
5. **It waits for a message.** It prints `Send @<username> any message from your
   Telegram account now. This waits for 2 minutes.` Then it calls `getUpdates` again
   and again until a message counts or the 2 minutes, counted from that line, are over.
   - **Each call** has `allowed_updates` as `["message"]`, and `timeout` as 20 seconds,
     or as what is left of the 2 minutes when that is less, in whole seconds rounded
     up. After an answer with updates, the next call has `offset` as the last
     `update_id` of that answer plus 1.
   - **A message counts** when its update has `message`, the `chat` of it has `type`
     `private`, and the `from` of it has `is_bot` false. Every other update is passed
     over without a line.
   - **The updates of one answer are gone through in their order.** Each that counts is
     asked about, as in step 6, before any further call.
   - **What a call answers is looked at even when the 2 minutes ended while it was
     open.** Only then, with no message that counts: `No message came in 2 minutes.
     Nothing was changed.`, status 1.
   - **Refused or not reached while it waits:** the lines of step 4, status 1.
6. **Is it the human?** For a message that counts it asks `A message came from
   <account>. Is this you? [y/N] `. The account is the `first_name` of `from`, then a
   space and `last_name` when there is one, then ` (@<username>)` when there is one. On
   "yes" it goes on, and the updates left in that answer are dropped. On "no" it prints
   `Left out.`, the 2 minutes start anew, and it goes on with the next update of the
   answer, or waits again as in step 5 without printing that step's line again.
7. **The first message.** Since AP-118, before it, one more `getUpdates` with `offset`
   past the last update of the answer the human said yes to, and `timeout` 0, so that
   Telegram drops what `connect` read, the human's own message among them. It fails as
   the calls of step 4 do, and nothing is written. Then it calls `sendMessage` with
   `chat_id` as the `id` of the message's `chat`, and `text` as `The Agents Portal is
   connected.` Refused: `The message could not be sent: <description>. Nothing was
   changed.`, status 1. Not reached: `The message could not be sent: Telegram could not
   be reached. Nothing was changed.`, status 1.
8. **The file is written,** with the key, that chat's `id`, the bot's `username` and
   the account. It prints `Connected to @<bot>, in the chat with <account>.` and ends
   with status 0. Until AP-118 a connection could be replaced, and the older file stayed
   as it was until this step; since AP-118 `connect` ends at step 1 when one is in
   place. When the file cannot be written: `The connection could not be kept:
   <the file's path> cannot be written. Nothing was changed.`, status 1. The chat has
   the first message by then, and the file is as it was.

- **What ends the waiting:** a message that counts, 2 minutes with none, or a call that
  failed. A human who answers "no" each time is asked again for as long as messages
  come.
- **The 2 minutes, the 20 seconds and the 10 seconds are given to the code that
  connects by whoever starts it.** The command gives these. A test gives shorter ones,
  so that no test waits.

**`status`**

It reads the file and calls nothing. Its status is 0 in each case.

- **A connection:** `Connected to @<bot>, in the chat with <account>.`
- **No file:** `Not connected.`
- **A file that cannot be read:** `Not connected: <the file's path> <the reason>.`

**`disconnect`**

It calls nothing and sends nothing. Its status is 0, but for its last case.

- **A file is there,** readable or not: it is removed, and it prints `Disconnected.`
- **No file:** `Not connected.`
- **What is at the file's path cannot be removed,** as with a folder there: `<the
  file's path> could not be removed.`, on the error output, and here alone the status
  is 1.

**The running doc** gets the three commands, with what the human needs before
`connect`: a bot made with BotFather, and its key.

**Left to later:** the line of `connect` that says where the switch is, to AP-106, the
button on the Activity page, and anything in an answer of the API, to AP-108, the switch
in the record. In this work item no page and no answer changes.

**For the step of questions, later:** Telegram remembers the `allowed_updates` of the
last call. The code that reads the answers to questions sends its own list with each
call.

**The cases the tests have**

- The setting: not set, an `http://` and an `https://` address, one with "/" at its
  end, the empty text, `http://` alone, `ftp://x` and a word with no "://".
- The file's name: for `portal.sqlite`, for a name with no dot, and for a name with two
  dots.
- The file: written and read back with all four keys; its mode is 600; its folder made
  when missing; no `.new` file left after a write; a `.new` file left from before is
  replaced; no file; not JSON; a JSON list; each of the four keys missing; each with a
  wrong type; an empty `token`, `bot` and `account`; `chat` as 1.5; two keys at fault;
  a key beyond the four.
- A file that is not JSON and holds a key: its reason is searched for the key, and
  does not hold it.
- A call: answered; refused, with its code and description; nothing listens at the
  address; no answer in time; an answer that is not JSON. The text of each failure is
  searched for the key, and does not hold it.
- `connect`, all eight steps with a "yes": the lines in order, which of them are on the
  error output, the four keys of the file, and the message the stand-in got, with its
  chat.
- `connect`, already connected: "no" and an empty answer each leave the same bytes;
  `y` and `Y` each replace the file at step 8; "yes" and then a key that Telegram does
  not know leaves the same bytes; "yes" and then a refused `sendMessage` leaves the
  same bytes; a file that cannot be read is not asked about and is replaced. AP-118
  replaced the cases of a connection in place with its refusal, `To connect again, run
  disconnect first.`
- `connect`, each ending of steps 2 to 7, each with no file afterwards: no key; a key
  of spaces alone; `getMe` refused with 401, with 404 and with 429; `getMe` not
  reached; 409 at step 4; another code at step 4; step 4 not reached; refused while
  waiting; not reached while waiting; time over; a refused `sendMessage`;
  `sendMessage` not reached.
- `connect`, what counts: a message written before the command started is not offered;
  with nothing written before, the first call of step 5 has no `offset`; a message in
  a group and one from a bot are passed over, and the next private one is offered; an
  account with a first name alone, with a last name, and with a user name.
- `connect`, two messages that count in one answer: "no" to the first offers the
  second with no call in between.
- `connect`, a "no" and then a second message with "yes": the second account is in the
  file, step 5's line was printed once, and the 2 minutes started anew.
- `connect`, a message in the answer of a call that was open when the 2 minutes ended
  is still offered.
- `connect`, a key with spaces and a line end around it: the file holds it without
  them. An answer of ` y ` is "yes".
- `connect`, input that ends: at the key, as no key; at a question, as "no".
- `status` and `disconnect`: each of their three cases, with the reason in the line of
  a file that cannot be read.
- A folder at the file's path, and a file the user may not read: reading gives
  `cannot be opened`, `status` says so with status 0, `connect` is not asked about it
  at step 1, and `disconnect` of the folder ends with its line and status 1.
- `connect` with a folder at the file's path, to the end: the line of step 8 for a
  file that cannot be written, status 1, and the folder still there.
- At a terminal, a line typed before a question is dropped: tested on the code that
  asks, with an input that says it is a terminal.
- The script: no command, and an unknown one, each with status 1 on the error output.
  A wrong `PORT` stops a command with `FAILED: ` before its line.
- **No older test breaks.** `test/settings.test.ts` reads one setting at a time.
- **Not tested here:** the refusal in a worktree. It is the check that
  `tools/start-portal.sh` has. The script works out its folder from where it lies, so a
  test would need a worktree of this repository itself.

### The switch in the record, and its address (AP-108)

Settled on 2026-12-06. A reviewer checked it on the same day, before any code, and its
14 faults are corrected here. The switch was split in two before it was built: AP-108 records
it and lets an agent turn it, and AP-106 puts the line and the button on the Activity
page. So a turn's line in the feed, and what the API answers, are here.

**In the record**

- **One new kind of event, `telegram-switched`,** with `on`, true or false. Its project
  is the project that was turned, and its actor is who turned it.
- **A project's switch is on** when its newest `telegram-switched` has `on` true. A
  project with none is off.
- **A turn to what the switch already is adds no `telegram-switched`.** That holds for
  on when it is on, and for off when it is off or was never turned.
- **A project that is not known is refused,** as everywhere in the record, when it is
  turned and when it is read.
- **The switch is the project's own.** A turn in one project changes nothing in another.
- **The feed has an entry for each `telegram-switched`:** its `what` is
  `telegram-switched`, with `on`, its time, and `session` when a session turned it. It
  names no work item, so it has no slice and no epic.

**The address:** `POST /projects/{project}/telegram`

*What it takes*

- **`on` is needed:** true or false.
- **`session` is taken or left,** as for the order of open work: with it the session is
  recorded as who did it and the call is its sign of life, without it an API caller is.
- **A body that does not fit is refused with 400, before the sign of life:** `on` is
  missing or is not true or false, the text `"true"` included, or `session` is not a
  whole number from 1. A field the address does not know is ignored.

*What it does, in this order*

1. **The sign of life,** when a session is named, with the refusals it has at every
   address: a project or a session that is not known, and a session that has ended. A
   session that was taken for dead comes back with the call, as at every address.
2. **A project that is not known is refused with 404,** as at every address, also with
   no session named.
3. **The connection is read,** anew, from the file of AP-105.
4. **Turning on with no connection is refused with 409:** `Telegram is not connected.
   Connect it with "bash tools/telegram.sh connect", from any folder of the
   repository.` No connection
   is a file that is not there and a file that cannot be read alike. No
   `telegram-switched` is added. The sign of life of step 1 stays recorded. This
   refusal comes before the check whether the switch is on already: turning on a
   switch that is on, with no connection, is refused too.
5. **Turning off is never refused for the connection.** A switch that is on can be
   turned off when the connection is gone.
6. **The turn is recorded,** as "In the record" says.
7. **Its message is sent,** when the turn added a `telegram-switched` and there is a
   connection: one `sendMessage` to the connection's chat, with `text` as `Telegram is
   on for <key>, <name>.` or `Telegram is off for <key>, <name>.`, the project's key and
   name, and no other field beside `chat_id`. The call has the 10 seconds of AP-105.
   The record comes first: a turn stays recorded when its message is refused or
   Telegram is not reached.
8. **It is answered with 200:**
   - `telegram`, as the Activity answer has it, below, from the read of step 3 and the
     switch as it is after step 6. The file is not read a second time;
   - `changed`, true when a `telegram-switched` was added;
   - `message`: `sent`, `refused` or `not-reached` for the call of step 7, and `none`
     when no call was made.

- **A message that was refused or did not reach Telegram has one line in the portal's
  log,** beside the line the portal logs for every call that changes something:
  `Telegram refused the message for <key>: <code> <description>` or `Telegram was not
  reached for <key>`, with the project's key. The line holds no key of the bot and no
  address.
- **A turn waits for Telegram for 10 seconds at most.**

**The Activity answer** gains `telegram`, and every other key of it stays as it was:

- `connected`: true when the file of AP-105 gives a connection. A file that is not
  there, or that cannot be read, is false.
- `on`: whether the project's switch is on.
- `bot`: the bot's user name, without the "@", when `connected` is true. It is left out
  otherwise.

The file is read anew for each answer. No other answer of the API changes.

**Where the code gets the connection from.** Whoever puts the API together hands it the
reader of the connection's file and the address of Telegram. The portal hands it the
file beside its record. A test hands it a file in a folder of its own and a stand-in
for Telegram, or nothing, and then nothing is connected.

**The feed's sentence**

- **On:** `switched Telegram on`. **Off:** `switched Telegram off`. It follows who did
  it, as every sentence of the feed: "session 21 switched Telegram on", "an API caller
  switched Telegram off".
- **Its mark** is the one that a changed order of the open work has.

**Not in this work item:** the line and the button on the Activity page, the address
the button sends to, and the line of `connect` that says where the switch is. AP-106
has all three. An MCP tool for the switch: an agent turns it through
REST, as it sets the order of the open work.

**The cases the tests have**

The record, in `test/record/telegram-switch.test.ts`, written before the code:

- Never turned: off, and no event.
- On; on then off; on, off, on.
- On when on, off when never turned, off when off after a turn: no event added, each.
- A turn in one project, and then one in the other: each project has its own.
- A project that is not known: refused when turned and when read, and nothing added.
- The feed: an entry for each turn with `on` and who; none for a turn that changes
  nothing; none in the other project; every other entry as it was.

The address:

- A body that does not fit, each with 400 and nothing recorded, the sign of life not
  either: `on` missing, `"true"`, 1 and null; `session` as 0, 1.5 and `"1"`.
- A field it does not know is ignored.
- A project that is not known: 404, with and without a session. With a body that does
  not fit as well: 400.
- A session that is not known, and one that has ended: refused as at the order's
  address, and no `telegram-switched`.
- A session taken for dead turns the switch: it comes back, and the turn is recorded
  as its.
- On, connected: one `telegram-switched`, `changed` true, `message` `sent`, and the
  stand-in got one call with the chat and the text with the project's key and name,
  and no field beside `chat_id` and `text`.
- Off, connected, after on: the same with the text for off.
- On when on, connected: `changed` false, `message` `none`, no call to the stand-in,
  no `telegram-switched`, and with a session its sign of life is recorded.
- On with no file: 409 with its line, no `telegram-switched`, no call. With a session,
  its sign of life is recorded.
- On with a file that cannot be read: the same 409.
- Off when never turned, with no file: 200, `changed` false, `message` `none`.
- On when on, with the file removed since: the same 409.
- Off when on, with the file removed since: 200, recorded, `message` `none`, and
  `telegram` has `connected` false and `on` false.
- Telegram refuses the message, and Telegram is not reached: 200 each, the turn is
  recorded, `message` is `refused` and `not-reached`, and the log has one line with no
  key in it.
- Two projects: turning one leaves the other's `telegram.on` as it was.

The Activity answer:

- `telegram` in each of the four states of connected and on, with `bot` only when
  connected, and with a file that cannot be read.
- A test on a whole answer: every other key is as before.
- With nothing handed to the API: `connected` false.

The pages:

- The feed's sentence for on and for off, of a session and of an API caller.
- The Activity page still renders with a turn in its feed.

- **Older tests that break:** `test/api/activity.test.ts`, which compares a whole
  Activity answer.

**Where the new kind must be added,** so that no reader passes it over: the kinds of
event in `src/record/event.ts`; the kinds of entry, the entry's `on` and the list that
makes entries in `src/record/activity-feed.ts`, which drops a kind it does not know
without a fault; the entries in `src/pages/activity-answer.ts`; the marks in
`src/pages/marks.ts`; the sentences in `src/pages/feed-sentences.ts`; the refusals in
`src/api/refusals.ts`, for the 409.

**The other docs,** changed with this work item: [the records](records.md), the kind
of event; [the API](api-and-mcp.md), the address, `telegram` in the Activity answer
and the feed's entry; [the pages](pages.md), what the feed lists and its marks.

### The switch on the Activity page (AP-106)

Settled on 2026-12-06. A reviewer checked it on the same day, before any code, and its
10 faults are corrected here. The first of them changed how the button works: it was a
form sent to an address of the pages, which the portal's door refuses, and is now a
few lines of script that call the API's own address. AP-106 puts the switch of AP-108
on the Activity page: a line that says how it stands, and a button that turns it. It is
the first thing a page changes.

**The line**

- **Where:** in the page's content, under the line that says when the page was updated
  and above the sessions. Since AP-40, the Activity page as a live dashboard, the
  section "Work" stands between it and the sessions. It is part of what the page
  replaces every 5 seconds, so a turn made by an agent shows there without a reload.
- **It is made from `telegram` of the Activity answer,** which is always there since
  AP-108. Its four cases, and since AP-110 a fifth, `Telegram: on, not reached since
  <time>`, which the block of AP-110 has:

  | `connected` | `on` | The line reads | Button |
  | --- | --- | --- | --- |
  | true | false | `Telegram: off` and, after the button, `through @<bot>` | `Turn on` |
  | true | true | `Telegram: on` and, after the button, `through @<bot>` | `Turn off` |
  | false | false | `Telegram: not connected. Connect it with bash tools/telegram.sh connect, from any folder of the repository.` | none |
  | false | true | `Telegram: on, but not connected.` and, after the button, `Connect it with bash tools/telegram.sh connect, from any folder of the repository.` | `Turn off` |

- **Since AP-122 the line has a new form:** one mark, such as `Telegram on`, a switch in
  place of the button, and `via @<bot>`. [The pages](pages.md), "The look", "On the
  Activity page", has it, and holds where it differs from this table.
- **The command is shown as code,** and `through @<bot>` is muted. No test pins either
  style.
- **The bot's user name is shown as text,** as every text of a page: a "<" in it is no
  tag.

**The button**

- **It is a button with no form.** It has two attributes: `data-telegram-address`, the
  API's address of the switch for this project, `/api/projects/<project>/telegram`,
  with the project's key written as in the page's links; and `data-telegram-on`, with
  `true` for `Turn on` and `false` for `Turn off`.
- **A few lines of script turn it,** in the page beside the script that updates it. A
  click on the button sends `POST` to the button's address, with the header
  `Content-Type: application/json` and the body `{"on":true}` or `{"on":false}`, and no
  session. So the turn is recorded as an API caller's, and the feed reads "an API
  caller switched Telegram on".
- **The call goes through the portal's door as every call does.** Nothing of the door
  changes: it still checks the host and takes only JSON on a call that changes
  something, which is what keeps a page of another site from turning the switch. The
  portal logs its line for the call, as for every call that changes something.
- **While a call is under way a click sends nothing.** The script remembers that a
  call is under way, and does not lean on the button for it: the page replaces the
  button every 5 seconds, and a call can take 10. The button is disabled as well, to
  show it, and so is the button that a replacement brings in meanwhile.
- **When the call has ended, the page asks for itself again at once,** as it does every
  5 seconds, and shows the line as it is then. That holds whatever the call answered:
  200, the 409 of a connection that went away after the page was made, any other
  status, or no answer. With no answer from the portal, the page's own notice for that
  shows.
- **The page shows only the answer of its newest ask.** An answer that was asked for
  earlier and arrives later, as one of the 5 seconds' asks can after a turn, is
  dropped. So is an earlier ask that fails after a newer one was asked: only the newest ask's
  failure shows that the portal has not answered. Added on 2026-12-07, with AP-159.
- **The script listens for clicks on the whole page,** and not on the button, because
  the button is replaced every 5 seconds with the content around it.
- **Without script the button does nothing.** The page is then a plain page, as its
  self-update's rule says.
- **No address is added.** The pages gain no address of their own, and
  `GET /projects/{project}/activity` stays the only one of this page.

**`connect`** prints one more line after `Connected to @<bot>, in the chat with
<account>.`: `Turn Telegram on for a project at the top of its Activity page.`, on the
output, and only after a connection was made.

**The pages doc** loses its rule that nothing is changed from a page, but for this one
switch. **The running doc** says, after `connect`, where the switch is. The API's doc
and the build plan keep their lines on JSON alone: they stay true.

**The cases the tests have**

- The line, on the page made from an answer: each of the four cases, with its words,
  its button's label and two attributes, or no button at all.
- A bot's user name with "<" in it is shown as text.
- A project's key that needs it is written in the button's address as in the page's
  links.
- The page has the script once, also when the line has no button.
- The script's own function for a click, run without a browser on stand-ins, as the
  script that updates the page is tested: a click on a button with the two attributes
  sends one `POST` to its address with the JSON header and the body for `true` and for
  `false`; the button is disabled before the call; a click on anything else sends
  nothing; after an answer of 200, of 409, and after a call that fails, the page is
  asked for again once; a second click while the call is under way sends
  nothing, also on a button that replaced the first; a click on another button, and on
  a button without the two attributes, sends nothing, with a stand-in that answers
  only to the right thing looked for.
- The page's asking, run the same way: of two asks, the answer of the earlier that
  arrives after the later one's is not shown.
- A real portal in the test, connected: the address in the page's button, called as
  the script calls it, turns the switch; the Activity page then reads `Telegram: on`
  with `Turn off`, and its feed has "an API caller switched Telegram on".
- `connect`: the new line is last after a success, and is not printed when `connect`
  ends at any earlier step.
- **Older tests that break:** the two tests of `connect` that compare all its lines,
  in `test/telegram/connect.test.ts` and `test/telegram/telegram-script.test.ts`; and
  the two tests that make an Activity answer for a page without `telegram`,
  `test/pages/time-text.test.ts` and `test/pages/feed-commits.test.ts`. Each of these
  two gains `telegram`, not connected and off.

### The messages for what happens (AP-107)

Settled on 2026-12-06. A reviewer checked it on the same day, before any code, and its
17 faults are corrected here. The review of the code added two more of the rules: how
the 4,000 characters are counted, and a case the tests lacked. AP-107 sends what happens in a project to the chat while
the project's switch is on. One part of the design is left to a work item of its own,
AP-110: the Activity page saying when Telegram was last not reached.

**Since when the switch is on, in the record**

- **`onSince`:** the time of the project's newest `telegram-switched`, when its `on` is
  true. A project that is off, or was never turned, has none.
- **A project that is not known is refused,** as everywhere in the record.
- **`telegram` gains `onSince`,** that time, wherever the API answers it: in the
  Activity answer and in the answer of a turn. It is there when `on` is true and left
  out when `on` is false. Every other key stays as it was.

**The sender**

It is a reader of the API, as a page is: it reads the list of projects and the Activity
answer of each inside the process, and writes the lines of the feed as text. It keeps
what it has sent in memory and in a file of its own, outside the record.

**One pass.** A pass goes through these steps:

1. **The connection is read once,** from the file of AP-105. With no connection, a file
   that is not there or cannot be read alike, the pass ends: nothing more is read, sent
   or written.
2. **The projects are read anew,** from `GET /projects`, and taken in the order they
   were created. So a project made while the portal runs is taken by the next pass. A
   project whose Activity answer has `telegram.on` false is passed over, and what is
   kept of it stays. Since AP-117 such a project's questions still have their messages
   changed: [questions on Telegram](telegram-questions.md), "The question reaches your
   Telegram chat (AP-117)".
3. **The pass's time, for a project,** is the `asOf` of its Activity answer. It is a
   moment later than the time the feed was worked out with, which does no harm.
4. **Where it starts:** the later of the answer's `telegram.onSince` and the project's
   kept `floor`, or `onSince` when no floor is kept. An entry at or before that time is
   not sent, the one at exactly that time included.
5. **What is new:** the entries of the answer's `feed` that are of a kind that is sent,
   are later than the start of step 4, and whose key is not among the keys kept for the
   project. They are taken oldest first; of two of one time, in the feed's order
   turned round.
6. **Late and fresh.** An entry that is new and one hour old or more at the pass's time
   is late. The others are fresh.
7. **Whether more happened than is sent.** That is so when an entry is late. It is
   also so when the feed has its 50 entries and the oldest of them is later than the
   start of step 4 and, when a `lastPass` is kept for the project, later than that
   too: the feed no longer reaches back to where the sender left off.
8. **The text** has one line when more happened than is sent, `Some things that
   happened were not sent. The Activity page has them.`, and then the lines of the
   fresh entries, as "The lines" below says, oldest first, each on a line of its own.
9. **Fresh entries are taken while the text stays within 4,000 characters,** and at
   least one is taken. The characters are counted as Telegram counts them, in UTF-16
   units, which is what a text's length is in JavaScript. Those not taken stay new for
   the next pass. One of them that is an hour old by then is late then, and the line
   of step 8 says so.
10. **With nothing to say,** no line of step 8 and no fresh entry, nothing is sent.
11. **Otherwise one `sendMessage`** goes to the connection's chat, with `chat_id`,
    `text`, and `disable_notification` as true. `disable_notification` is left out, so
    that the message rings, when one of the entries taken is a session found dead or,
    since AP-294, a message from an agent, and when the text has the line of step 8.
12. **What is kept after the call, or with nothing to say:**
    - **Answered, and nothing to say:** the keys of the entries taken are added to the
      project's keys; `floor` becomes the pass's time less one hour, when that is later
      than the floor kept; `lastPass` becomes the pass's time; keys of entries at or
      before the new floor are dropped.
    - **Refused:** the same as answered. The message is left out, and the next ones
      are still sent. The log has `Telegram refused the message for <key>: <code>
      <description>`, with the project's key.
    - **Refused with `error_code` 429,** too many messages: as not reached.
    - **Not reached:** nothing is kept, so the next pass finds the same entries new.
13. **A fault in one project's pass** is logged, as `The pass for Telegram failed for
    <key>: <the fault's message>`, and the pass goes on with the next project.

- **The log when Telegram is not reached** has `Telegram was not reached for <key>`,
  since AP-111 with the reason after it,
  once, at the first pass of a project that does not reach it, and `Telegram is
  reached again for <key>` at the first pass that is answered or refused after it. In
  between it has no line for that project. This is kept in memory, and starts anew with
  the portal.
- **What happened just before the switch was turned off, and was not sent yet, is not
  sent,** then or later: turning it on again starts at the new turn.

**The kinds that are sent:** `session-took-lead`, `session-handed-off`,
`session-found-dead`, `session-came-back`, `item-claimed`, `item-finished`,
`defect-filed` and `push-recorded`, and since AP-294 `message-sent`. No other kind is,
a turn of the switch included:
its own message is sent when it is turned. A closed slice has no entry in the feed yet.

**An entry's key** is its `at`, `what`, `session`, `item` and `count`, in that order
with "|" between them, each as the answer has it, and empty where the entry has none.
Since AP-294 the last part of a message from an agent is the message's number, so that
two messages of one session at one time have two keys, and no other kind's key changes.

**The lines**

- **A line is the project's key, " · ", who did it, a space, and the feed's sentence:**
  `AP · session 21 claimed AP-104 (The design of the Telegram switch)`. Who and the
  sentence are the ones the Activity page shows for the entry, made by the same code.
  Then the tags are taken out, and after that each `&…;` is written as its character,
  in that order, so that a title of `<b>` stays. Then each run of spaces is one space.
  Where the page shows nobody, as for a push, the line is the key, " · " and the
  sentence: `AP · 1 commit was pushed to origin/main`.
- **The mark, the place of a work item and the first words that the page shows under a
  line** are not in the line.
- **A finish has a second line** when the entry that follows it in the answer's feed,
  the next older one, is a `note-added` of the same work item and the same session. It
  is the closing note, which is recorded with the finish, a moment before it. The
  second line is three spaces and the first words of that note's text.
- **A handoff has a second line** when its `done` has first words: three spaces and
  those, without the "- " they start with.
- **The first words** are taken as the page takes them for a note, by the same code:
  the first line that is not empty, with the spaces around it taken off.
- **A line of more than 300 characters is cut** to its first 299 and "…", counted as
  the page counts when it cuts first words. Each of the two lines of an entry is cut
  alone.

**What is kept, and where**

- **In memory, and in a file.** What is kept is in memory for as long as the portal
  runs, and that is what a pass goes by. The file is read once, when the sender
  starts, and is what a restart goes on from.
- **The file** is beside the record's file and named after it, as the connection's
  file is, with `telegram-sent.json` in place of `telegram.json`:
  `~/.local/share/agents-portal/portal.telegram-sent.json`.
- **It holds one JSON object,** with a key for each project that something was kept
  for: `floor` and `lastPass`, each a time, and `sent`, the list of keys. What was sent
  of the questions, since AP-117, is in a file of its own:
  `~/.local/share/agents-portal/portal.telegram-questions.json`.
- **When it is written:** after a call that was answered or refused, and otherwise
  when the `lastPass` it holds for a project is more than one minute older than the
  one in memory. So a quiet project costs one small write a minute, and not one each
  5 seconds.
- **It is written as the connection's file is:** to a file with `.new` added, then
  renamed.
- **A write that fails** is logged once, as `What was sent to Telegram could not be
  kept: <the file's path>`, and not again until a write has worked. The pass goes on
  from memory, so nothing is sent twice while the portal runs.
- **A file that is not there, or that cannot be read as that,** is taken as nothing
  kept. Then a project starts at its `onSince` again, and what happened since, and is
  less than one hour old, is sent a second time.

**The timer**

- **When the portal has started,** a pass runs every 5 seconds: 5 seconds after the
  pass before it has ended. So no two passes run at one time.
- **A pass that throws** is logged, and the next one still comes.
- **The timer does not keep the portal from stopping.**
- **The sender reads the API inside the process, as the pages do,** and not through
  the portal's door. So a read that fails is logged once, by the pass.
- **With `TELEGRAM_API_URL` not set, the real Telegram is called,** and only when a
  project's switch is on and the portal is connected. A second portal has no
  connection, so its passes end at step 1. Since AP-117, also to change the message of
  a question while that project's switch is off: since AP-165 that question stays
  open, and its message loses its buttons.

**What it costs the portal.** A pass with no connection reads one small file. A pass
with a connection reads the Activity answer of every project, and since AP-117 its
questions too, about 5.5 ms more on the real record, which works each
project's feed out from its events, every 5 seconds, and writes one small file a
minute for each project that is on. The read is the one an open Activity page makes.
AP-33, the portal stays fast as its record grows, is where that is measured. Since AP-33
that read takes about 0.2 seconds on this build's record of 19,132 events, against 2.6
before: [the records](records.md), "How the log is read". Since AP-120, what it takes on
a record of 100,000 entries is in [the records](records.md), "What the answers
keep".

**Left to AP-110,** the Activity page says when Telegram was last not reached: the
line "Telegram: on, not reached since 14:02:07". Its rules are the next block.

**The other docs,** changed with this work item: [the API](api-and-mcp.md), `onSince`
and the lines of the log; [running the portal](../running/running.md), the lines of
the log and the file; the [scope](../scope/scope.md), a session that came back, and a
message with no session.

**The cases the tests have**

The record, in `test/record/telegram-on-since.test.ts`, written before the code:

- Never turned, and off after on: no `onSince`.
- On: the time of the turn. On, off, on: the time of the second turn on.
- On when on, later: `onSince` stays the first turn's time.
- Another project's turn changes nothing. A project that is not known is refused.

The answers: `onSince` in the Activity answer and in the answer of a turn when on,
none when off, and every other key as before.

A pass, each run on a portal in the test, with a stand-in for Telegram, a clock the
test moves, and a folder of its own for the two files:

- No connection, and a file that cannot be read: no call, and no file written.
- The switch off: no call, though things happened.
- Things that happened before the turn on are not sent, and neither is an entry at
  exactly `onSince`.
- The first pass, with no `lastPass` kept, and few entries: no line that more
  happened.
- Each of the eight kinds, alone: one call, with its line word for word. A push reads
  `AP · 1 commit was pushed to origin/main`.
- A kind that is not sent, each of a note, a finding and a turn of the switch: no call.
- A claim, a finish with a closing note and a push in one pass: one call, with four
  lines in order, and `disable_notification` true.
- A finish with a closing note on a clock that moves between the note and the finish:
  the second line is there.
- A finish with no closing note has one line. A finish that follows a note of another
  work item has one line. A handoff with `done` has two, and one whose `done` is empty
  has one.
- A session found dead: the call has no `disable_notification`. With another entry in
  the same call too.
- A second pass with nothing new: no call. The same entries are not sent twice, also
  after the sender is made anew over the same file.
- Two entries of one time and kind for different work items: both are sent.
- Not reached: nothing kept; the next pass, reached, sends the same lines; the log
  has the "not reached" line once over three such passes, and "reached again" once.
- Refused: the log's line, the entries are not sent again, and the next new entry is.
- Refused with 429: as not reached, and the lines are sent by the next pass.
- An entry that is new and more than an hour old: the first line says that more
  happened, the entry's own line is not sent, it is not sent later either, and the
  call has no `disable_notification`.
- An entry of exactly one hour is late. One of a second less is fresh.
- More than 50 entries since the last pass: the first line says that more happened.
- Fifty entries of kinds that are not sent since the last pass, the oldest later than
  `lastPass`: the first line says that more happened.
- A text that would pass 4,000 characters: the entries left out are sent by the next
  pass, none twice and none lost. A text of emoji is counted in UTF-16 units.
- An entry left out for the 4,000 characters that is an hour old at the next pass:
  the first line says that more happened, and the entry is never sent.
- A line of more than 300 characters is cut, each of the two lines of an entry alone.
- A title of `<b>` with "&" and two spaces in a row: the line has them as characters,
  and one space.
- The kept file: missing, not JSON, and of another shape, each taken as nothing kept.
- The kept file cannot be written: the message is sent once and not again by the
  next passes, and the log has its line once.
- A pass with nothing to say, twice within a minute: the file is written at most once.
- Two projects on: each gets its own call, with its own key before each line, in the
  order the projects were created. One of them off: only the other.
- A project created after the sender started, and turned on: the next pass takes it.
- A fault in the pass of the first project: the second is still sent, and the fault is
  logged.
- The switch turned off with entries not sent yet, and on again: they are not sent.

The timer: it runs a pass again after the pass before it has ended, a pass that throws
does not end it, stopping it ends it, and starting it twice runs one chain of passes.
One test has the timer and the sender together, built as the portal builds them, on a
portal in the test: something happens, and the message arrives with no pass called by
hand. Tested with a few milliseconds in place of
the 5 seconds.

- **Older tests that break:** `test/api/telegram-switch.test.ts` and
  `test/api/activity-telegram.test.ts`, which compare the whole of `telegram` while
  the switch is on. Each gains `onSince`.

### The page says when Telegram was last not reached (AP-110)

Settled on 2026-12-06. A reviewer checked it on the same day, before any code, and its
6 faults are corrected here. AP-110 is the part left out of AP-107: the Activity page,
and the Activity answer, say that the portal's tries to send do not reach Telegram, and
since when.

**A try, and how it ends**

- **A try** is one `sendMessage` for a project: the message of a pass, of AP-107, or
  the message of a turn of the switch, of AP-108. Since AP-117, also the `sendMessage`
  and the `editMessageText` of a question.
- **A try ends as not reached** when Telegram was not reached, or refused it with
  `error_code` 429, too many messages. That holds for a pass and for a turn alike.
- **A try ends as reached** when it was answered, or refused with another code.
- **A pass or a turn that makes no call is no try:** a pass with nothing to say or
  that throws, a turn that changes nothing, a turn on refused for no connection.

**What the portal keeps**

- **For each project, the time since when it is not reached:** set by a try that ends
  as not reached, when none is set, to the time of the portal's own clock at the end
  of that try. It is the clock the record and the log's lines have, which a test
  moves. A later try that ends as not reached leaves it. A try that ends as reached
  takes it away.
- **A turn that changes the switch takes it away first,** before its own try, on and
  off alike. So a time from before the switch was turned off never comes back.
- **Of two tries, the one that ends last decides.**
- **It is kept in memory alone,** in one place that the sender, the address of the
  switch and the Activity address share. It starts anew with the portal: after a
  restart nothing is set until a try fails.
- **Each project has its own.**
- **The log's lines stay as they are.** "Not reached" and "reached again" of AP-107 go
  on counting the tries of a pass alone, and a turn's 429 is still logged as refused.
  Since AP-111 the "not reached" line also says why.

**The Activity answer**

- **`telegram` gains `notReachedSince`,** that time, when one is set for the project
  and both `connected` and `on` are true. Otherwise it is left out. Every other key
  stays as it was.
- **The answer of a turn does not have it.** Its `message` says what became of its own
  try, and stays as AP-108 has it: `refused` for a 429.

**The line on the page**

- **With `notReachedSince`, the line reads `Telegram: on, not reached since <time>`,**
  then the button `Turn off`, then `through @<bot>`, as the line of AP-106 for
  connected and on. The time is written as every clock time of the page: `14:02:07`,
  with the date before it when it is not the day of the answer.
- **Without it, every line is as AP-106 has it.**
- **The line changes on its own,** with the page's update every 5 seconds.

**What stays so, and is meant.** The line says that the last try failed, not that
Telegram cannot be reached now:

- **After a turn whose message was not reached, a quiet project keeps the line** until
  its next try. A pass tries again every 5 seconds while it has something to send, so
  there the line goes away when Telegram is back.
- **A connection removed and made again leaves the time set.** While there is no
  connection the answer leaves it out, and with the new connection it is there again,
  until the project's next try.

**The other docs,** changed with this work item: "The switch" at the top of this doc
and the table of AP-106, the fifth line; [the API](api-and-mcp.md), `notReachedSince`;
[the pages](pages.md), the Activity page's line.

**The cases the tests have**

The Activity answer, on a portal in the test with the stand-in for Telegram and a clock
the test moves:

- Connected and on, no try yet: no `notReachedSince`.
- A pass not reached: `notReachedSince` is the clock's time then. A second pass not
  reached, later: the same time. A pass answered after it: none.
- A pass refused with 429: set. A pass refused with 403 after a pass not reached:
  none.
- A turn on whose message is not reached: set. A turn on whose message is refused
  with 429: set. A turn on whose message is refused with 403: none.
- Not reached, then the switch turned off: none in the answer. Turned on again with
  the message answered: none.
- Not reached, the switch turned off with its message not reached, the clock moved,
  and turned on with its message not reached: the time of the turn on, not an older
  one.
- Not reached, then the connection's file removed: none in the answer. The file
  written again: the time is there again.
- A turn on whose message is not reached, and then a pass with nothing to say: the
  time stays.
- Not reached, then a turn on that changes nothing: the time stays.
- Two projects on, one not reached: the other has none.
- A portal made anew over the same files, after a time was set: none.
- The answer of a turn has no `notReachedSince`, also when its message is not reached.
- Every other key of the answer stays as it was.
- One test through the portal's own timer: the stand-in stopped, something happens,
  and the Activity answer has `notReachedSince` with no pass called by hand.

The line, on the page made from an answer:

- With `notReachedSince` of the day of the answer: the words, the button `Turn off`,
  and `through @<bot>`, in that order, with the time as `HH:MM:SS`.
- With one of the day before: the date before the time.
- Each of the four lines of AP-106, from an answer with no `notReachedSince`: as
  before.

- **Older tests that change:** none of the tests themselves. The helper
  `test/telegram/sender-scene.ts` builds a sender of its own, and must hand it the
  portal's place for the time, so that a pass called by hand shows in the portal's
  answer.

### The log says why Telegram was not reached (AP-111)

Settled on 2026-12-06. A reviewer checked it on the same day, before any code, and its
7 faults are corrected here. AP-111 is a defect of AP-105: a call that does not reach
Telegram ended with no word of why. On the real portal the first try after a quiet
spell failed three times on that day, and the log could not tell a slow network from a
wrong answer.

**The reason of a call that is not reached**

- **A call that ends as not reached now has a reason and how long it took.** The
  reason is one of three, in fixed words:

  | What happened | The reason reads |
  | --- | --- |
  | The call's limit passed, before an answer began or while it was read: any fault named `TimeoutError` | `no answer within <n> s`, with the limit in seconds, such as `no answer within 10 s` |
  | The request threw anything else before an answer began | `the connection failed`, and the fault's code in brackets when it has one: `the connection failed (ECONNREFUSED)` |
  | An answer began and could not be used: reading it threw anything but a `TimeoutError`, it is not JSON, it is JSON of neither shape Telegram answers with, or it has `ok` true and a `result` that does not fit | `the answer could not be read (HTTP <status>)`, such as `the answer could not be read (HTTP 502)` |

- **The fault's code** is looked for on the thrown fault, then on its `cause`, then on
  each of its cause's `errors` in order. The first `code` that passes the check is
  written: it is a text, made of capital letters, digits and "_" alone, and at most 40
  characters long. With none that passes, the reason has no brackets. A code that is a
  number, as a passed limit has, is no code here.
- **Making the reason never throws.** A part of the fault that throws when it is read
  counts as not there.
- **Nothing else of the fault is ever written:** not its message, not its stack. The
  address of a call holds the bot's key, and a fault's message may quote the address.
  A bot's key has a ":", so it can never pass as a code.
- **How long it took** is the time from the start of the call to its end, measured
  with the machine's steady clock, `performance.now`, and not with the portal's clock,
  which a test stops. It is rounded up to whole milliseconds.
- **The limit in the first reason** is the whole time the call was given: the portal's
  wait, and what the call asked Telegram to hold it for. It is its milliseconds
  divided by 1,000, written as JavaScript writes a number: `10`, `0.05`, `1.05`.

**The log's lines**

- **`Telegram was not reached for <key>: <reason>, after <n> ms`,** such as `Telegram
  was not reached for AP: the connection failed (ECONNREFUSED), after 12 ms`. That is
  the line of a turn of the switch, of AP-108, and of a pass, of AP-107, alike.
- **A pass still logs it once,** until Telegram is reached again, with the reason of
  the first try that failed. When that first try was refused with 429, which for a
  pass is not reached, the line reads `Telegram was not reached for <key>: refused
  with 429`, with no time. It is the one line of that outage, like any other.
- **A turn still logs it at each try.** A turn refused with 429 is logged as a refusal,
  as before: `Telegram refused the message for <key>: 429 <description>`.
- **One piece of code writes these lines,** and the line of a refusal, for the turn
  and for the pass. Until now each had a copy.
- **Every other line stays as it is,** and so do the lines that `connect` and `status`
  print, the answers of the API and what the pages show.

**The other docs,** changed with this work item: the block of AP-105 above, "not
reached" now carries a reason; the block of AP-107, the log's line; the block of
AP-110; [the API](api-and-mcp.md), "What the portal logs"; [running the
portal](../running/running.md).

**The cases the tests have**

A call, against the stand-in for Telegram:

- The stand-in stopped: `the connection failed (ECONNREFUSED)`.
- The stand-in answers text that is not JSON: `the answer could not be read (HTTP
  200)`. With status 502: `(HTTP 502)`. JSON of neither shape, and `ok` true with a
  `result` that does not fit: the same reason.
- The stand-in closes the connection halfway through its answer: `the answer could
  not be read (HTTP 200)`.
- The stand-in holds its answer past a limit of 50 ms: `no answer within 0.05 s`. It
  sends the status and holds the rest past the limit: the same. For `getUpdates` that
  asked for 1 second, with a wait of 50 ms: `no answer within 1.05 s`.
- How long it took is a whole number of milliseconds, and about the limit when the
  limit passed: the test allows it 5 ms less, since the limit's timer and the steady
  clock are not the same clock.
- Answered and refused calls end as before, with no reason.

The reason, from a fault made by hand:

- A fault whose message holds a key and "/bot": the reason has neither.
- A code on the fault itself, on its cause, and on the first and the second of its
  cause's `errors`: each is found, in that order.
- A code that does not pass, and a later one that does: the later one is written.
- A code with a small letter, with a ":", of 41 characters, and one that is the number
  23: no brackets.
- A fault that is not an object: `the connection failed`.
- A fault whose name, cause, code or list of errors throws when it is read: `the
  connection failed`, and nothing is thrown.

The log:

- A turn whose message is not reached: the line, word for word but for the time.
- A turn refused with 429: the line of a refusal, as before.
- A pass not reached three times: one line, with the first reason. Reached again, and
  not reached: a second line.
- A pass refused with 429: `Telegram was not reached for AP: refused with 429`. Then
  a pass not reached: no second line.
- No line holds the key or "/bot".

- **Older tests that change:**
  - `test/telegram/telegram-api.test.ts`: the three that compare `{ kind: "not
    reached" }` whole gain the reason and the time.
  - `test/api/telegram-switch.test.ts` and `test/telegram/sender-reach.test.ts`: those
    that compare the line `Telegram was not reached for AP` whole gain the reason;
    the one of a pass's 429 reads `refused with 429`.
  - The stand-in, `test/telegram/stand-in-telegram.ts`, learns to answer with another
    status, to send a status and hold the rest, and to close halfway.
