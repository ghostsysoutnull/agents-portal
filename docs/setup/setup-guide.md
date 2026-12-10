# Setting this repository up on the Agents Portal

You are an agent in a repository that a human wants on the Agents Portal. The portal
records which session worked on which work item, and what it cost. Follow these steps
in order. This guide came from the portal at `{portal}`, whose folder on this machine is
`{folder}`.

Steps 1 to 3 write nothing. Check everything first.

A human must be at this session. Claude Code asks the human before you write
`.mcp.json` or a file under `.claude/`, and before some commands. That is expected:
wait for the answer. When a write or a command is refused, stop there, write nothing
more, go around the refusal by no other way, and tell the human what is written and
what is not. With nobody to answer, Claude Code refuses the first write, and you leave
nothing behind.

## 1. Check the place

- You are at the top of a git clone: `git rev-parse --show-toplevel` prints the folder
  you are in.
- `python3 --version` says 3.9 or newer: the two scripts of `/lead`, the repository
  script and the worktree script need it.

When either fails, stop, write nothing, and tell the human which.

## 2. Find the project

Read `.mcp.json`, when there is one.

- **It has a server `agents-portal`** whose `url` is `{portal}/mcp/` and a key, such as
  `{portal}/mcp/AB`. `http://localhost:` with the same port is this portal too. The
  repository was set up before, and the project is that key. Run
  `curl -s {portal}/api/projects/THE-KEY`.
  - **The answer has `refusal`:** the portal does not have that project. Ask whether
    the registration is from a setup of this repository that stopped half way. On a
    yes, ask for the project's name when you have none, and create it in step 5. On a
    no, it is a clash, for step 3.
  - **The portal has the project, and `.claude/skills/lead` is not there:** the setup
    never ended, and the key may have been taken by another repository since. Say the
    project's name, from the answer, and ask whether that project is this
    repository's. On a no, it is a clash, for step 3.
- **It is not there, or has no server `agents-portal`.** The project is new. Take its
  key and its name from the human's request. Propose what the human did not give, from
  the repository's name, and ask once: the key is in every work item's id for good. A
  key is 2 to 10 capital letters and digits and starts with a letter. Run
  `curl -s {portal}/api/projects` first, and propose no key that is taken.
  - **The key the human gave is taken.** Ask whether that project is this repository's,
    from a setup that stopped half way. On a yes, go on and leave step 5 out. On a no,
    ask for another key.
- **Anything else,** such as a file that is not JSON or a server `agents-portal` with
  another address: a clash, for step 3.

## 3. Look for clashes

A clash is something that carries the portal's own name and says another thing. Look
for every one of these:

- `.mcp.json` is not JSON.
- `.mcp.json` has a server `agents-portal` whose `type` is not `http`, or whose `url`
  is not this portal's address with `/mcp/` and a key at its end, or names a project
  this portal does not have and the human did not say to create.
- `.mcp.json` names a project that the human said is not this repository's.
- The human's request names a key, and `.mcp.json` names another.
- `.claude/settings.json` is not JSON, or its `env` is not an object, or its
  `permissions.allow` is not a list.
- `.claude/settings.json` has `CLAUDE_CODE_DISABLE_TERMINAL_TITLE` in `env` with a
  value that is not `"1"`.
- `.claude/skills/lead`, `.claude/skills/handoff` or `.claude/skills/retrospective` is
  there, and the `description` at the top of its `SKILL.md` does not name the Agents
  Portal, or it has no `SKILL.md` or no `description`.
- `.claude/commands/` has a command named `lead`, `handoff` or `retrospective`, in the
  folder itself or in a folder under it.

On one clash or more: stop, write nothing, create no project, and tell the human each
file and what you found in it. Mend none yourself.

## 4. Write the registration

It is the first thing written, before the project is created: when this write is
refused, nothing is left behind, on the portal or in the repository. Leave this step
out when `.mcp.json` has the server already.

In `.mcp.json`, under `mcpServers`, write the server `agents-portal`, with the
project's key in place of `THE-KEY`. Other servers stay.

```json
{
	"mcpServers": {
		"agents-portal": {
			"type": "http",
			"url": "{portal}/mcp/THE-KEY"
		}
	}
}
```

When the write is refused, stop here: create no project and write no other file. Tell
the human that Claude Code refused the registration, and that a human must be at the
session to allow it.

## 5. Create the project

Only when the portal does not have it. Send the key and the name as JSON, with a name
that holds a quote written as JSON asks:

```
curl -s -X POST {portal}/api/projects -H 'content-type: application/json' -d '{"key":"THE-KEY","name":"The name"}'
```

When the answer has `refusal`, the key was taken since step 2, and the project of that
key is another repository's. Tell the human what the answer says, and ask for another
key. Write the new key into the registration in place of the first, and create that
project. When you get no other key, or the write is refused, take the server
`agents-portal` out of `.mcp.json` again when you can, and stop: tell the human whether
`.mcp.json` still names the other repository's project.

## 6. Write the other files

Keep everything that is there and is not the portal's. When a write is refused, stop
there: asking again finds the registration and brings the rest.

**`.claude/settings.json`:** read `"{folder}/templates/settings.json"`. Add each key
of its `env` and each entry of its `permissions.allow` that is missing. Take nothing
out.

**The three skills:** for `lead`, `handoff` and `retrospective`, copy each file of
`"{folder}/templates/skills/NAME/"` to `.claude/skills/NAME/`, over an older one of the
portal's. Other files in those folders stay. Note which files differed before: you name
them in step 9.

## 7. Install the repository script

It tells the portal of this clone's commits and pushes.

```
python3 "{folder}/templates/repository-script.py" install
```

It prints one line. When the line starts with `Refused`, keep it for step 9 and go on:
the sessions work without the script, and the portal shows no commits of this
repository.

## 8. Install the worktree script

It makes, brings up to date and removes worktrees of this clone, a folder for each
session. Its `install` names the clone's main branch, the branch new worktrees start
from, copies the script into the clone's git folder, and makes the clone known to the
portal.

```
python3 "{folder}/templates/worktree-script.py" install
```

It prints one line.

- **The line says to name the branch with `--main-branch`:** when
  `git rev-parse --verify --quiet HEAD` prints nothing, the repository has no commit
  yet, and no branch to name. Do not ask: keep the line for step 9. Otherwise ask the
  human which branch new worktrees start from, such as `origin/main`, and run it again
  with the answer:

  ```
  python3 "{folder}/templates/worktree-script.py" install --main-branch THE-BRANCH
  ```

- **Any other line that starts with `Refused`,** and a second refusal: keep it for
  step 9 and go on. The sessions work without the script, and the project's Worktrees
  page says how to make the clone known later.

## 9. Tell the human

Commit nothing: the files are the human's to commit. Add no line to `CLAUDE.md`. Say,
in a few lines:

- The project's key, and its page: `{portal}/projects/THE-KEY`.
- Each file you wrote or changed, and each skill of the portal's that differed before
  you replaced it.
- The line the repository script printed, and the line the worktree script printed.
  When the repository has no commit yet, say that the worktree script's `install` is
  run again once it has one.
- The command that makes a worktree, from any folder of the clone:
  `python3 "$(git rev-parse --git-common-dir)/agents-portal-worktrees/worktree.py" make NAME`.
- That a project names its own steps for a new worktree, such as installing its
  dependencies, in `.agents-portal/worktree-steps.sh`. The worktree script runs that
  file with `bash` in the worktree, after it makes it and after it brings it up to
  date.
- Any file you wrote that `.gitignore` keeps out of git.
- Whether `.claude/settings.local.json` sets `CLAUDE_CODE_DISABLE_TERMINAL_TITLE` to
  another value: it wins over the repository's.

Then the steps that stay with the human:

- **The portal's tools:** start a new Claude Code session in this repository, approve
  the server `agents-portal` when Claude Code asks, and type `/lead`. A session started
  before the registration was written does not have the tools.
- **Telemetry,** once for the machine. Run `printenv OTEL_EXPORTER_OTLP_ENDPOINT`, and
  read `~/.claude/settings.json`, when there is one. Look in its `env` for these six:

  ```json
  "CLAUDE_CODE_ENABLE_TELEMETRY": "1",
  "OTEL_LOGS_EXPORTER": "otlp",
  "OTEL_EXPORTER_OTLP_PROTOCOL": "http/json",
  "OTEL_EXPORTER_OTLP_ENDPOINT": "{portal}",
  "OTEL_LOG_TOOL_DETAILS": "1",
  "OTEL_LOG_USER_PROMPTS": "1"
  ```

  The sixth makes Claude Code send the text of the prompts and of the model's answers
  to the portal, which keeps only the time of a prompt.

  - **An address that is not this portal's,** in the file or printed by `printenv`, or
    a file that is not JSON: say what you found and where the reports go now. Change
    nothing and ask nothing. `localhost` with the same port is this portal.
  - **All six are there with these values:** say nothing.
  - **Otherwise** some or all are missing, and no other address is named: show the
    missing ones, and ask whether you may add them. On a no, add nothing. A machine with
    the first five and not the sixth is this case: show the sixth, and say what it sends.
- **The status line,** once for the machine, so that the Activity page shows how full
  each session's context is. Read `statusLine` in `~/.claude/settings.json`. Only the
  human's own settings: when the repository's `.claude/settings.json` names a status
  line, say that its sessions show that one, and change nothing there.
  - **None:** ask whether you may write `~/.claude/agents-portal-status-line.py`, which
    reads the JSON on its standard input as `data`, adds the lines below, and prints the
    model's name and the share. Then name it in `statusLine`, as
    `{"type": "command", "command": "python3 ~/.claude/agents-portal-status-line.py"}`.
  - **A command that runs one script you can read:** show the lines below, fitted to the
    script's language, and ask whether you may add them where the script has `data`.
  - **Anything else,** such as a command that is no file, or a script that sends the
    share already: say what you found and change nothing.
  - **No `curl` on the machine:** say so and add nothing.
  - **On a no,** add nothing.

  ```python
  # Agents Portal: send the share of the context used when it changes.
  import json, os, subprocess
  used = (data.get("context_window") or {}).get("used_percentage")
  if used is not None and data.get("session_id"):
      sent = os.path.expanduser("~/.cache/agents-portal/context-" + data["session_id"])
      last = open(sent).read() if os.path.exists(sent) else None
      if last != str(used):
          os.makedirs(os.path.dirname(sent), exist_ok=True)
          open(sent, "w").write(str(used))
          body = json.dumps({"claudeCodeSessionId": data["session_id"], "usedPercentage": used})
          subprocess.Popen(
              ["curl", "-s", "-m", "2", "-o", "/dev/null", "-H", "content-type: application/json",
               "-d", body, "{portal}/api/context"],
              stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
              start_new_session=True,
          )
  ```

  The script runs every few seconds and a call costs the portal about 35 ms, so the lines
  send a share only when it differs from the one sent last for that session.
- **The tab's title,** once for the machine: in Windows Terminal, "Suppress title
  changes" is turned off for the profile, under Settings, the profile, Advanced.
- **Telegram** is off for a new project. Its switch is on the project's Activity page.
