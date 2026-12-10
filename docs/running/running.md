# Running the portal

Written on 2026-12-05, with AP-35.

How to start and stop the portal, keep it running, and read what it logs. The portal is
one process on `http://127.0.0.1:4270`. Its record is the file
`~/.local/share/agents-portal/portal.sqlite`, outside every folder of code, so stopping
it loses nothing.

## As a service

The usual way. The portal runs as a service of your user, with no terminal to keep open.
Every command works from any folder of the repository: the main one, or any session's.

| To | Run |
| --- | --- |
| Make the service and start it, once | `bash tools/portal-service.sh install` |
| Bring it to the pushed code and restart it | `bash tools/portal-service.sh update` |
| Start it | `bash tools/portal-service.sh start` |
| Stop it | `bash tools/portal-service.sh stop` |
| Stop and start it, on the code it has | `bash tools/portal-service.sh restart` |
| See whether it runs | `bash tools/portal-service.sh status` |
| Read what it logs, and follow it | `bash tools/portal-service.sh logs` |
| Remove the service | `bash tools/portal-service.sh uninstall` |

`install` refuses when port 4270 is taken. Stop a portal that runs in a terminal first,
with Ctrl+C. Since AP-217, `PORT=4271 bash tools/portal-service.sh install` puts the
service on another port, and its unit keeps it for the other commands, so with systemd
only. So a second user of this machine can run a portal beside this one. `install` of
this service refuses a `DATABASE_FILE`: it keeps the real record.

### The service's folder

**The service runs the code of a folder of its own,** beside the main folder and named
after it: `agents-portal-service`. It only ever holds pushed code, so the portal can be
restarted at any moment, whoever asks for it. Changed on 2026-12-08, with AP-183: until
then the service ran the code of the main folder, in which a session also built, and a
restart had to wait until that session's code was committed.

- **It is a git worktree with no branch,** at a commit of `main` on `origin`. No session
  is started in it, and nothing is changed or committed there by hand.
- **A service's folder that is on a branch is refused** by `install` and by `update`,
  before anything changes: a session may build there. The line says to move it away,
  then run `install`. A folder in the middle of a rebase has no branch, and is not
  refused. Since AP-228, in place of `tools/worktree.sh`, which refused the name
  `service`. The worktree script leaves the folder alone by its own rules: it has no
  branch, so bringing it up to date and removing it are refused, and making `service`
  meets "{folder} is there already."
- **A folder of that name that is not a worktree of this repository,** or a symbolic
  link of that name, is left as it is, and `install` and `update` are refused.
- **`restart`, `start`, `stop`, `status` and `logs` work on the same service from every
  folder.** `restart` runs the code the service's folder has at that moment.
- **`uninstall` removes the service alone.** The service's folder and the record are
  left as they are.

**The portal answers** when the service is active and a request for `/api/projects` is
answered with 200. `install`, `start`, `restart` and `update` each wait for that after
they start the service: one try every half second, for 20 seconds at most. The service
must be active at each try and still after the answer, so a portal that runs in a
terminal on the same port does not pass for it. Before each start they clear the
service's count of failed starts, with `systemctl --user reset-failed`: five failed
starts within a minute would refuse the next one.

**`update` brings the folder to the pushed code and restarts the portal.** Any session
runs it after every push, with a time limit of 5 minutes.

1. It fetches from `origin`.
2. It puts the service's folder at `main` of `origin`, and installs the dependencies
   when their list changed since they were last installed whole.
3. It restarts the service and waits until the portal answers, as above.
4. Since AP-228, once the folder is at the pushed code and the portal answers on it, or
   the service is stopped, it runs the worktree script's `install` from the service's
   folder, `python3 {service's folder}/templates/worktree-script.py install`, and
   writes what it says. That brings the copy of the script in the clone up to date,
   names the main branch and makes the clone known to the portal:
   [worktrees](../design/worktrees.md), "The copy in a clone is the script as it was at
   its install". An `update` that fails runs none.
5. Its last line says which commit the service's folder holds now, and whether the
   portal was restarted. It stays last: the operator reads it.

- **The worktree script's `install` runs only for the real service,** and only when
  the port in the service's folder's `.mcp.json` is the port the service answers on:
  `.mcp.json` names 4270 in every copy of this repository, and `install` tells the
  portal it names. On another port the line says "The worktree script was not
  installed: .mcp.json names port 4270, and this service answers on 4271.", and with no
  port there, that `.mcp.json` names none. A stopped portal gives "Installed. The
  portal did not answer". Whatever `install` ends with, `update` ends with 0; when
  `python3` cannot be run, the line says so.
- **Nothing is restarted** when the commits that came in changed only files under
  `docs/`, `test/`, `.claude/` or `.agents-portal/`, or `CLAUDE.md`: the portal runs
  none of them. `.agents-portal/` joined them with AP-228. Nor when
  the folder is at `main` of `origin` already, that commit is the last one the portal
  answered on, and the service is active. The line says which.
- **When the dependencies cannot be installed, or the portal does not answer in the 20
  seconds,** `update` puts the folder back at the last commit the portal answered on,
  with that commit's dependencies, restarts the service and waits in the same way. It
  ends with `FAILED`, the service's last lines, and whether the portal answers again on
  the older code.
- **A commit on which the portal did not answer is not tried twice.** `update` keeps
  its id, and while `main` of `origin` is still that commit it is refused at once, with
  a line that says so. Dependencies that could not be installed are not kept so: that
  can be the network, and the next `update` tries the commit again.
  `bash tools/portal-service.sh update again` forgets the kept commit and tries it once
  more, for when the cause was not in the commit.
- **When the dependencies of the older commit cannot be installed either,** nothing is
  restarted. `update` ends with `FAILED` and says whether the portal still answers.
- **An `update` that is stopped part way** leaves the folder at pushed code, with
  dependencies that may be half installed. The next `update` sees that the commit is not
  one the portal answered on, installs the dependencies again and goes on.
- **`update` is refused, and nothing changes,** when `origin` is not reached, when the
  service is not installed, when the service does not run the service's folder, when
  that folder is on a branch, and when `git status` shows a tracked file changed in the
  service's folder. The line says
  which. Files that git does not track are left alone.
- **A service that was stopped with `stop` is not started by `update`.** The folder is
  brought to the pushed code with its dependencies, and the line says that the portal
  runs it once it is started. So a portal that runs in a terminal meanwhile is left
  alone, and an `update` with nothing new installs nothing.
- **A service that failed is started by `update`,** as one that runs is restarted. So a
  push that mends a portal that is down reaches it. systemd tells the two apart: a
  stopped service is `inactive`, any other state that is not `active` counts as failed.
- **The dependencies are made whole in every case,** also when the new commits need no
  restart.
- **`restart` keeps the commit too,** when the portal answers after it: it is then the
  last one the portal answered on. So does `start`, when it found the service not
  active. A `start` of a service that runs already starts nothing and keeps nothing.
- **One at a time.** `update` and `install` hold one lock, in the repository's common
  git folder. A second one waits for it, for 3 minutes at most, then goes on from where
  the folder is then. After 3 minutes it is refused, and is run again.

### Where the record is

**The real record is `~/.local/share/agents-portal/portal.sqlite`,** with the files of
Telegram beside it. No folder of code holds it, so no clean-up of a folder can delete
it. Changed on 2026-12-08, with AP-183, from `data/portal.sqlite` in the main folder.

- **The place is fixed** under the home folder. `XDG_DATA_HOME` does not change it, so
  the service and a terminal can never disagree on where the record is.
- **The portal has no data file of its own choosing any more.** Started with no
  `DATABASE_FILE`, `node src/main.ts` refuses with one line. So code that is half built
  never opens the real record by mistake, and never starts on an empty one.
- **Only the code of the service's folder opens the real record.** `install` of the real
  service writes the path of the service's folder into the file `service-folder`,
  beside the record. The portal refuses to start, and `tools/telegram.sh` to run, when
  `DATABASE_FILE` names the real record and the code is in any other folder, or the
  file is missing or cannot be read. So a build folder of whatever name, and the
  service's folder of another clone, never open it. Two paths name the same file or
  folder when the system leads both to the same one: through symbolic links, which it
  resolves before a `..` that follows them, and through a hard link. A `DATABASE_FILE`
  that starts with `file:` is refused: SQLite would read it as an address, not a path.
- **The scripts name the real record themselves,** when no `DATABASE_FILE` is set: the
  service, `tools/start-portal.sh` and `tools/telegram.sh`, each with the code of the
  service's folder, from whichever folder they are called.
- **The real record keeps the 30 minutes of silence** as before: the portal refuses
  `SILENCE_LIMIT_MINUTES` when `DATABASE_FILE` names this place.

**The move, once.** `install` of the real service moves a record that is still in the
main folder's `data/`. Its steps, in this order:

1. **It refuses first what it can see:** both places hold a `portal.sqlite`, where it
   names both and never chooses between two records; or a file named `portal.*` in the
   main folder's `data/` has a file of the same name at the new place.
2. **It makes the service's folder,** with its dependencies, while the portal still
   runs.
3. **When the main folder's `data/` holds `portal.sqlite` and the new place holds
   none,** it stops the service and turns it off, so that nothing starts it again, then
   moves every file named `portal.*` to the new place, the record last. It says what it
   moved.
4. **It writes `service-folder`** beside the record, then **the service** so that it
   runs the service's folder, turns it on, starts it and waits until the portal answers.

- **When a file cannot be moved,** `install` ends with `FAILED` and says which files are
  where. The service stays stopped and turned off. Because the record moves last,
  running `install` again moves the rest.
- **While the main folder's `data/` still holds `portal.sqlite` and the new place holds
  none,** `tools/start-portal.sh` refuses to start the real portal, and names `install`.
  So no start in between makes an empty record at the new place.
- **`tools/telegram.sh` refuses in the same case,** with the same line.
- **On a machine with no systemd for user services,** `install` does steps 1 to 3
  without the service, and `update` steps 1 and 2. Each ends with a line that says to
  start the portal in a terminal, with `bash tools/start-portal.sh`. The other commands
  are refused there, as before.
- **On this machine,** the session that pushes AP-183 runs `install` right after its
  push. Until then the service runs the main folder as before, and `update` is refused.

### What keeps it running

- **It is started again when it fails,** after 2 seconds. Five failed starts within a
  minute stop the retries; `status` then shows why.
- **It starts with your Linux session,** without a command.
- **On WSL it lives as long as WSL runs.** Windows stops WSL some time after its last
  terminal closes, and the portal stops with it. It starts again with the next terminal.
- **It does not pick up new code by itself.** Run `update` after each push.

The service is a systemd user service named `agents-portal`. Its file is
`~/.config/systemd/user/agents-portal.service`, written by `install`.

## In a terminal

`bash tools/start-portal.sh` starts the portal and keeps it in that terminal until
Ctrl+C. Its log lines appear there. Stop the service first: both want port 4270.

- **With no `DATABASE_FILE`, it runs the code of the service's folder on the real
  record,** from whichever folder it is called. With no service's folder yet, it is
  refused and names `install`.
- **With `DATABASE_FILE`, it runs the code of the folder it is in** on that file: a
  second portal. A `DATABASE_FILE` that names the real record is refused outside the
  service's folder, as "Where the record is" says.

## What it logs

One line for each write, each call of an MCP tool, each batch of reports, each refusal
and each fault, and one when Telegram refuses a message, is not reached, or is reached
again. A read that is answered is not logged. "What the portal logs" in
[the API design](../design/api-and-mcp.md) has each kind of line with an example.

## A second portal, to try things out

Never try things out on the real record. A second portal has its own name, its own port
and its own data file, and runs the code of the folder `install` is run in:

```bash
PORTAL_SERVICE=agents-portal-trial PORT=4271 DATABASE_FILE=/tmp/trial.sqlite \
  bash tools/portal-service.sh install
```

`install` under a name of its own is refused without `PORT` and `DATABASE_FILE`, and
when `DATABASE_FILE` names the real record. It moves no record. Pass the same
`PORTAL_SERVICE` to the other commands, and remove it with `uninstall` when you are
done. "Where the portal listens" in [the API design](../design/api-and-mcp.md) has the
portal's settings.

To try `update` itself, a second portal is installed from a service's folder: in a
clone made for the trial, `git worktree add --detach ../<clone>-service origin/main`,
then `install` there under a name of its own. `update` under that name, from the clone,
then works on that folder and that service, as it does for the real one, but runs no
worktree script's `install`: that folder's `.mcp.json` names the real portal.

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
- `agents-portal-states/moves-{id}`, one file for each command of git, with the branches
  it moved after the hook's first run; it stays until the state is sent;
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
once, from any folder: with no `DATABASE_FILE`, `tools/telegram.sh` runs the code of the
service's folder on the real record.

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

- **Where it is kept:** `~/.local/share/agents-portal/portal.telegram.json`, which only your user can read and
  which is not in git. The key is in no other place: not in the record, not in a log.
- **What it has sent** is kept in `~/.local/share/agents-portal/portal.telegram-sent.json`, so that a restart
  sends nothing twice. It holds no key. Deleting it loses nothing: what happened in
  the last hour is then sent once more, and one message says that some older things
  were not sent. Since AP-117, what was sent of the questions is kept in
  `~/.local/share/agents-portal/portal.telegram-questions.json`. Deleting it sends each open question once
  more, with a sound, and leaves the buttons on the messages of questions closed since.
  Since AP-118, the number of the last thing the portal read from your bot is kept in
  `~/.local/share/agents-portal/portal.telegram-read.json`. Deleting it makes the portal read again what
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

Claude Code sends its reports to the portal when six settings are in
`~/.claude/settings.json`. [Capture](../design/capture.md), "Switching it on", lists
them. On this machine four were added on 2026-12-05, and the file as it was before is
kept beside it as `settings.json.before-telemetry`. The fifth,
`OTEL_LOG_TOOL_DETAILS`, was added later the same day: it makes the reports carry the
real names of sub-agents, where they said `custom` before. The sixth,
`OTEL_LOG_USER_PROMPTS`, makes them carry the prompts, of which the portal keeps only
the time.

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
