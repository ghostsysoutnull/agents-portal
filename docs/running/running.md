# Running the portal

Written on 2026-12-05, with AP-35.

How to start and stop the portal, keep it running, and read what it logs. The portal is
one process on `http://127.0.0.1:4270`. Its record is the file `data/portal.sqlite`, so
stopping it loses nothing.

## As a service

The usual way. The portal runs as a service of your user, with no terminal to keep open.

| To | Run |
| --- | --- |
| Make the service and start it, once | `bash tools/portal-service.sh install` |
| Start it | `bash tools/portal-service.sh start` |
| Stop it | `bash tools/portal-service.sh stop` |
| Stop and start it, after the code changed | `bash tools/portal-service.sh restart` |
| See whether it runs | `bash tools/portal-service.sh status` |
| Read what it logs, and follow it | `bash tools/portal-service.sh logs` |
| Remove the service | `bash tools/portal-service.sh uninstall` |

`install` refuses when port 4270 is taken. Stop a portal that runs in a terminal first,
with Ctrl+C.

**The service runs the code of the main folder,** the one `install` was run in. Any other
folder made with `bash tools/worktree.sh ready <name>`, for one more session, has no
record of its own, so the real portal is never started there:

- **`install` is refused there for the real service,** whatever else is set. A second
  portal, under a name of its own in `PORTAL_SERVICE`, is installed there as below.
- **`tools/start-portal.sh` is refused there** unless `DATABASE_FILE` names a data file.
- **`restart` restarts the same service from every folder,** on the code that is in
  the main folder at that moment. "Several sessions at once" in the
  [build guidelines](../build/guidelines.md) says which session may do it.

Added on 2026-12-05, with AP-72, for one such folder. Since 2026-12-06, with AP-100, it
reads for any number of them.

### What keeps it running

- **It is started again when it fails,** after 2 seconds. Five failed starts within a
  minute stop the retries; `status` then shows why.
- **It starts with your Linux session,** without a command.
- **On WSL it lives as long as WSL runs.** Windows stops WSL some time after its last
  terminal closes, and the portal stops with it. It starts again with the next terminal.
- **It does not pick up new code by itself.** Run `restart` after a change to `src/`.

The service is a systemd user service named `agents-portal`. Its file is
`~/.config/systemd/user/agents-portal.service`, written by `install`.

## In a terminal

`bash tools/start-portal.sh` starts the portal and keeps it in that terminal until
Ctrl+C. Its log lines appear there. Stop the service first: both want port 4270.

## What it logs

One line for each write, each call of an MCP tool, each batch of reports, each refusal
and each fault, and one when Telegram refuses a message, is not reached, or is reached
again. A read that is answered is not logged. "What the portal logs" in
[the API design](../design/api-and-mcp.md) has each kind of line with an example.

## A second portal, to try things out

Never try things out on the real record. A second portal has its own port and its own
data file:

```bash
PORTAL_SERVICE=agents-portal-trial PORT=4271 DATABASE_FILE=/tmp/trial.sqlite \
  bash tools/portal-service.sh install
```

Pass the same `PORTAL_SERVICE` to the other commands, and remove it with `uninstall`
when you are done. "Where the portal listens" in
[the API design](../design/api-and-mcp.md) has the portal's settings.

## Timing the answers

`bash tools/time-answers.sh <record> <size>` times each answer of the portal on a copy
of a record, grown to about `<size>` entries. It never touches the record it is given,
nor the running portal: it starts a second portal of its own on a free port, and stops
it when it ends. `--save <folder>` keeps each answer, to compare two runs byte for byte,
and `--new-report` records one report before each answer. The rules and the figures are
in [the records](../design/records.md), "What the answers keep".

## The repository script

Written on 2026-12-05, with AP-65.

A repository tells the portal of its commits and pushes by itself, through a git hook
that runs the repository script. [Commits and pushes](../design/commits-and-pushes.md)
has its rules.

| To | Run, in the clone |
| --- | --- |
| Install it, or move the repository to another project or address | `python3 {portal}/templates/repository-script.py install` |
| Bring its copy in the clone up to date, after the portal's script changed | the same `install`, run again |
| Remove it | `python3 "$(git rev-parse --git-common-dir)/hooks/agents-portal-repository.py" uninstall` |
| Send what waits, now | `python3 "$(git rev-parse --git-common-dir)/hooks/agents-portal-repository.py" send` |

`{portal}` is the portal's own folder. `git rev-parse --git-common-dir` names the clone's
git folder from anywhere in the clone, and from its worktrees too, where `.git` is a file. `install` reads the portal's address and the
project from `.mcp.json`, and says in one line what it did or why it refused.

**Where it keeps its things,** in the clone's common git folder, the one
`git rev-parse --git-common-dir` names, shared by all its worktrees:

- `hooks/reference-transaction`, the hook, and `hooks/agents-portal-repository.py`, a copy
  of the script;
- `agents-portal-states/registration.json`, the project and the portal's API address;
- `agents-portal-states/` also holds the states noted and not yet sent, one file each;
- `agents-portal-states/last-error`, one line: when and what went wrong last. It is gone
  once a state is taken.

**While the portal is stopped,** commits and pushes go through as usual. The script
tries again three more times, in 22 seconds, so a restart loses nothing. After that,
what was noted is dropped, and `last-error` says the portal did not answer. The next
commit, push or fetch that moves a branch sends every commit the portal lacks. "Send
what waits, now" in the table above goes through the same tries, so it can take those
22 seconds before it returns. Changed on 2026-12-06, with AP-90.

## Telegram

Added on 2026-12-06, with AP-105. The portal can reach you on Telegram, through a bot of
your own. [The design](../design/telegram.md) says what it sends. Connecting is done
once, in the main folder.

**Before it:** make a bot on Telegram. Open a chat with `@BotFather`, send `/newbot`,
and answer its two questions. It gives you the bot's key, a line such as
`123456789:AAH...`. Keep it to yourself: whoever has it can use the bot.

```bash
bash tools/telegram.sh connect
```

- It asks for the bot's key, which is not shown while you paste it.
- It asks you to send your bot any message from your Telegram account, and then
  whether the account it saw is you.
- On "y", your chat gets "The Agents Portal is connected."
- It waits 2 minutes for your message. After that it ends, and you run it again.
- With a connection in place it changes nothing and says to run `disconnect` first:
  Telegram lets one program read a bot, and the portal reads it while it is connected.
  Since AP-118.
- Then turn Telegram on for a project with the button at the top of its Activity page.
  Until then nothing more is sent.

```bash
bash tools/telegram.sh status       # connected or not, and to which bot
bash tools/telegram.sh disconnect   # forget the bot and the chat
```

- **Where it is kept:** `data/portal.telegram.json`, which only your user can read and
  which is not in git. The key is in no other place: not in the record, not in a log.
- **What it has sent** is kept in `data/portal.telegram-sent.json`, so that a restart
  sends nothing twice. It holds no key. Deleting it loses nothing: what happened in
  the last hour is then sent once more, and one message says that some older things
  were not sent. Since AP-117, what was sent of the questions is kept in
  `data/portal.telegram-questions.json`. Deleting it sends each open question once
  more, with a sound, and leaves the buttons on the messages of questions closed since.
  Since AP-118, the number of the last thing the portal read from your bot is kept in
  `data/portal.telegram-read.json`. Deleting it makes the portal read again what
  Telegram still holds, up to 24 hours of it: a tap on a question answered since gets
  its last line, a message answers no question asked after it, and nothing is answered
  twice, though the bot may say again what it said.
- **A second portal has no connection.** The file is named after the record's file, so
  a portal with a data file of its own sends nothing to your Telegram.
- **No restart is needed.** The portal reads the file when it needs it.
- **"Telegram: on, but not connected"** on the Activity page: the switch is on and
  the portal has no connection. Run `connect` again, or turn the switch off.
- **"Telegram: on, not reached since 14:02:07"** on the Activity page: the last try to
  send failed. The portal tries again every 5 seconds while it has something to send.
  Its log says why, once for each time it stops getting through: no answer in time,
  the connection failed, the answer could not be read, or too many messages (429).

## Telemetry

Claude Code sends its reports to the portal when five settings are in
`~/.claude/settings.json`. [Capture](../design/capture.md), "Switching it on", lists
them. On this machine four were added on 2026-12-05, and the file as it was before is
kept beside it as `settings.json.before-telemetry`. The fifth,
`OTEL_LOG_TOOL_DETAILS`, was added later the same day: it makes the reports carry the
real names of sub-agents, where they said `custom` before.

- **A session sends reports only if it started after the settings were added.**
- **Every Claude Code session on the machine sends them,** whatever its project. The
  portal drops the reports of sessions that never took the lead.
- **While the portal is stopped, the reports are lost.** The sessions work as usual.

## The tab's title

Added on 2026-12-08, with AP-180. The terminal tab that a session's Claude Code runs in
reads which session it is. [Session names](../design/session-names.md), "The tab's
title", has the rules.

| When | The tab reads |
| --- | --- |
| From `/lead` until the session has a name | `session 44` |
| Once it has a name | `44 session names` |
| After `/handoff` | `44 handed off` |

- **The skills set it,** with `python3 .claude/skills/lead/tab-title.py 44`. The script
  asks the portal for the session, finds the tab of the Claude Code it runs under, and
  says in one line whether it set the title. It never stops the session.
- **Windows Terminal with WSL: turn "Suppress title changes" off** for the profile, once
  on each machine: Settings, the profile, Advanced. The profile that WSL makes has it
  on, and then no program sets a tab's title.
- **A tab you renamed by hand keeps your name,** whatever a program writes. Clear the
  rename to give the tab back to the session.
- **The setting:** `CLAUDE_CODE_DISABLE_TERMINAL_TITLE=1`, in the `env` of the
  repository's own `.claude/settings.json`, which setting up a repository copies from
  `templates/settings.json`. It stops Claude Code from writing its own title over the
  session's, in that repository alone. With it you lose Claude Code's own title on the
  tab, and the titles Claude Code makes up for its sessions in the list to resume from.
  A session started before the setting keeps Claude Code's titles until it ends.
- **Other terminals:** it is checked on Windows Terminal with WSL alone. Inside tmux or
  screen the title goes to the pane, not the tab. Where the script finds no terminal, it
  says so.
