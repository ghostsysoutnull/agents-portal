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
   the key when asked. The script checks the key with Telegram and shows the bot's name.
3. **The script asks the human to send the bot any message,** shows the name of the
   account that wrote, and asks whether that is them. On yes, that chat is the one the
   portal talks to.
4. **The script sends "The Agents Portal is connected." to that chat,** and says where
   the switch is.

- **What is kept:** the key and the chat, in `data/telegram.json`, readable by the
  human's user only. `data/` is not in git. The file sits beside the record's file, so
  a second portal run to try things out has no connection and sends nothing.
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
  connects, and has no button.
- **What turning it does:** the page sends the change to the portal, and the portal
  records it. A project with no such record is off.
- **Turned on:** Telegram gets "Telegram is on for AP, Agents Portal." Only what happens
  from that moment on is sent. Nothing older is.
- **Turned off:** Telegram gets "Telegram is off for AP, Agents Portal." as its last
  message.
- **The feed has a line for each turn:** "Telegram was switched on" and "Telegram was
  switched off".
- **An agent can turn it too,** through the API, as the vision's principle 9 asks. The
  address is `POST /api/projects/{project}/telegram`, with `on` as true or false.
- **Turning it to what it is already records nothing** and sends nothing.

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
  whether Telegram is connected, on, and reached.
- [The pages](pages.md): the switch on the Activity page, and its two lines in the feed.
- [Running the portal](../running/running.md): the three commands of
  `tools/telegram.sh`.

## The work items

Three, each of 15 to 25 minutes, in this order. They are made on the portal, with their
epic and their slice, once this design is agreed.

1. **Connecting:** the three commands, the file, and the portal reading it.
2. **The switch:** its record, its address, its lines in the feed, and the switch on the
   Activity page.
3. **The messages:** the timer, the list of what is sent, the words, and what happens
   when Telegram cannot be reached.

## Left out

- **Questions and answers, and the menu.** They are the next two steps.
- **Reading anything from Telegram** while the portal runs. In this step only the
  `connect` command reads from it, once.
- **Choosing which messages are sent.** The scope has it under "Later".
