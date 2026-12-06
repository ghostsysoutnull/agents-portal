# Design: Telegram

Status: agreed on 2026-12-06. It holds the first of the three steps:
connecting, the switch and the messages for what happens. Questions and answers, and the
menu, are added to this doc when their turn comes.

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
- **One timer:** every 5 seconds, and only while a project's switch is on.
- **One secret:** the bot's key. It is kept in a file beside the record, never in the
  record, because nothing recorded can be erased.
- **One control on a page:** the switch.

## Connecting the portal to Telegram

Done once, by the human, with one command.

1. **The human makes a bot on Telegram,** with BotFather, Telegram's own bot for making
   bots. Telegram gives the bot a key.
2. **The human runs `bash tools/telegram.sh connect`** in the main folder, and pastes
   the key when asked. The script checks the key with Telegram and shows the bot's user
   name.
3. **The script asks the human to send the bot any message,** shows the name of the
   account that wrote, and asks whether that is them. On yes, that chat is the one the
   portal talks to.
4. **The script sends "The Agents Portal is connected." to that chat.** Since AP-106,
   the button on the Activity page, the script also prints where the switch is.

- **What is kept:** the key and the chat, in `data/portal.telegram.json`, readable by
  the human's user only. `data/` is not in git. The file is named after the record's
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
  "Telegram: on", with a button that turns it.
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
| Everything else the feed lists | no |

**What a message reads**

The sentence is the feed's own, so Telegram and the Activity page say the same thing in
the same words. Before it stand the project and who did it:

```
AP · session 21 claimed AP-104, The design of the Telegram switch
AP · session 21 finished AP-103, The vision and the scope say what the portal does on Telegram
   The vision and the scope now say what the portal does on Telegram, and the human agreed both.
AP · 1 commit was pushed to main
AP · session 19 was found dead
```

- **A finish carries the first line of its closing note,** and a handoff the first entry
  of its "done".
- **No link to the portal's pages.** The portal answers on this machine only, so a link
  would not open on a phone.
- **Things that happen close together arrive as one message,** one line each, so that a
  finish, its push and the next claim do not ring three times.
- **They arrive without a sound.** A session found dead is the exception. Questions,
  when they are built, will ring.

**How they are sent**

- **Every 5 seconds the portal reads the feed of each project whose switch is on,** as
  the Activity page does, and sends the lines that are new. The feed is read, and not
  the single events, because "found dead" is no event: it is worked out from silence.
- **The portal remembers the last line it sent for each project,** outside the record.
  A restart sends nothing twice and loses nothing.
- **When Telegram cannot be reached,** the portal tries again at each turn of the timer.
  What is less than one hour old is then sent late, in order. What is older is counted
  in one line: "23 things happened while Telegram could not be reached. The Activity
  page has them."
- **A message that Telegram refuses** is written to the portal's log and left out. The
  next ones are still sent.
- **The Activity page says so** when the last try failed: "Telegram: on, not reached
  since 14:02".

## What it costs

- **The agents:** nothing. No tool, no skill and no briefing changes in this step.
- **The portal:** one read of the feed every 5 seconds for each project whose switch is
  on. It is the read an open Activity page already makes.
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
  `.telegram.json` added when the name has no dot. With nothing set that is
  `data/portal.telegram.json`. For `/tmp/trial.sqlite` it is `/tmp/trial.telegram.json`.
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

Each is `POST {TELEGRAM_API_URL}/bot{token}/{method}` with a JSON body: `getMe`,
`getUpdates` and `sendMessage`. Each ends in one of three ways:

- **Answered:** Telegram's answer has `ok` true. The call gives its `result`.
- **Refused:** Telegram's answer has `ok` false. The call gives its `error_code`, a
  number, and its `description`, a text.
- **Not reached:** the connection failed, no answer came in time, or the answer was not
  JSON with `ok` as true or false. In time is 10 seconds, and for `getUpdates` 10
  seconds more than the `timeout` it asked Telegram to wait.
- **The address of a call holds the key.** So "not reached" carries no text of the
  error that was thrown, and no error and no log line holds the address.

**All three commands**

- **Node reads the key from the terminal itself.** `tools/telegram.sh` hands on the
  command's name and nothing else. The key never passes through an argument or the
  environment, where other programs of the machine could see it.
- **What a command refuses, in this order,** each with status 1 and on the error
  output:
  1. No command, or one it does not know: it prints how it is used.
  2. A worktree with `DATABASE_FILE` not set, as `tools/start-portal.sh` refuses it:
     `FAILED: this folder is a worktree, and the record is in the main folder; run this
     in <the main folder>`. The file would sit beside an empty record that no portal
     reads.
  3. A wrong setting: `FAILED: ` and the setting's line. The settings are read as the
     portal reads them, so a wrong `PORT` stops a command too.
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
   connected to @<bot>, in the chat with <account>.` and asks `Replace it? [y/N] `. On
   "yes" it goes on. On "no" it prints `Nothing was changed.` and ends with status 0. A
   file that cannot be read is not asked about: it goes on.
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
7. **The first message.** It calls `sendMessage` with `chat_id` as the `id` of the
   message's `chat`, and `text` as `The Agents Portal is connected.` Refused: `The
   message could not be sent: <description>. Nothing was changed.`, status 1. Not
   reached: `The message could not be sent: Telegram could not be reached. Nothing was
   changed.`, status 1.
8. **The file is written,** with the key, that chat's `id`, the bot's `username` and
   the account. It prints `Connected to @<bot>, in the chat with <account>.` and ends
   with status 0. When a connection is replaced, the older file stays as it was until
   this step. When the file cannot be written: `The connection could not be kept:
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
  same bytes; a file that cannot be read is not asked about and is replaced.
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
   Connect it with "bash tools/telegram.sh connect", in the main folder.` No connection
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
  AP-108. Its four cases:

  | `connected` | `on` | The line reads | Button |
  | --- | --- | --- | --- |
  | true | false | `Telegram: off` and, after the button, `through @<bot>` | `Turn on` |
  | true | true | `Telegram: on` and, after the button, `through @<bot>` | `Turn off` |
  | false | false | `Telegram: not connected. Connect it with bash tools/telegram.sh connect, in the main folder.` | none |
  | false | true | `Telegram: on, but not connected.` and, after the button, `Connect it with bash tools/telegram.sh connect, in the main folder.` | `Turn off` |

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
  dropped.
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
