# Setting this repository up on the Agents Portal

You are an agent in a repository that a human wants on the Agents Portal. The portal
records which session worked on which work item, and what it cost. Follow these steps
in order. This guide came from the portal at `{portal}`, whose folder on this machine is
`{folder}`.

Steps 1 to 3 write nothing. Check everything first.

Claude Code asks the human before you write `.mcp.json` or a file under `.claude/`, and
before some commands. That is expected: wait for the answer. When a write or a command
is refused, stop there and tell the human what is written and what is not.

## 1. Check the place

- You are at the top of a git clone: `git rev-parse --show-toplevel` prints the folder
  you are in.
- `python3 --version` says 3.9 or newer.

When either fails, stop, write nothing, and tell the human which.

## 2. Find the project

Read `.mcp.json`, when there is one.

- **It has a server `agents-portal`** whose `url` is `{portal}/mcp/` and a key, such as
  `{portal}/mcp/AB`. `http://localhost:` with the same port is this portal too. The
  repository was set up before, and the project is that key. Run
  `curl -s {portal}/api/projects/THE-KEY`: an answer with `refusal` is a clash, for
  step 3.
- **It is not there, or has no server `agents-portal`.** The project is new. Take its
  key and its name from the human's request. Propose what the human did not give, from
  the repository's name, and ask once: the key is in every work item's id for good. A
  key is 2 to 10 capital letters and digits and starts with a letter. Run
  `curl -s {portal}/api/projects` first, and propose no key that is taken.
  - **The key the human gave is taken.** Ask whether that project is this repository's,
    from a setup that stopped half way. On a yes, go on and leave step 4 out. On a no,
    ask for another key.
- **Anything else,** such as a file that is not JSON or a server `agents-portal` with
  another address: a clash, for step 3.

## 3. Look for clashes

A clash is something that carries the portal's own name and says another thing. Look
for every one of these:

- `.mcp.json` is not JSON.
- `.mcp.json` has a server `agents-portal` whose `type` is not `http`, or whose `url`
  is not this portal's address with `/mcp/` and a key at its end, or names a project
  this portal does not have.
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

## 4. Create the project

Only when it is new. Send the key and the name as JSON, with a name that holds a quote
written as JSON asks:

```
curl -s -X POST {portal}/api/projects -H 'content-type: application/json' -d '{"key":"THE-KEY","name":"The name"}'
```

When the answer has `refusal`, stop and tell the human what it says. Nothing is written
yet.

## 5. Write the files

Keep everything that is there and is not the portal's. Write `.mcp.json` first: once it
is there, a setup that stops later is taken up again by asking again.

**`.mcp.json`:** under `mcpServers`, the server `agents-portal`, with the project's key
in place of `THE-KEY`. Other servers stay.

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

**`.claude/settings.json`:** read `"{folder}/templates/settings.json"`. Add each key
of its `env` and each entry of its `permissions.allow` that is missing. Take nothing
out.

**The three skills:** for `lead`, `handoff` and `retrospective`, copy each file of
`"{folder}/templates/skills/NAME/"` to `.claude/skills/NAME/`, over an older one of the
portal's. Other files in those folders stay. Note which files differed before: you name
them in step 7.

## 6. Install the repository script

It tells the portal of this clone's commits and pushes.

```
python3 "{folder}/templates/repository-script.py" install
```

It prints one line. When the line starts with `Refused`, keep it for step 7 and go on:
the sessions work without the script, and the portal shows no commits of this
repository.

## 7. Tell the human

Commit nothing: the files are the human's to commit. Add no line to `CLAUDE.md`. Say,
in a few lines:

- The project's key, and its page: `{portal}/projects/THE-KEY`.
- Each file you wrote or changed, and each skill of the portal's that differed before
  you replaced it.
- The line the repository script printed.
- Any file you wrote that `.gitignore` keeps out of git.
- Whether `.claude/settings.local.json` sets `CLAUDE_CODE_DISABLE_TERMINAL_TITLE` to
  another value: it wins over the repository's.

Then the steps that stay with the human:

- **The portal's tools:** start a new Claude Code session in this repository, approve
  the server `agents-portal` when Claude Code asks, and type `/lead`. A session started
  before the registration was written does not have the tools.
- **Telemetry,** once for the machine. Run `printenv OTEL_EXPORTER_OTLP_ENDPOINT`, and
  read `~/.claude/settings.json`, when there is one. Look in its `env` for these five:

  ```json
  "CLAUDE_CODE_ENABLE_TELEMETRY": "1",
  "OTEL_LOGS_EXPORTER": "otlp",
  "OTEL_EXPORTER_OTLP_PROTOCOL": "http/json",
  "OTEL_EXPORTER_OTLP_ENDPOINT": "{portal}",
  "OTEL_LOG_TOOL_DETAILS": "1"
  ```

  - **An address that is not this portal's,** in the file or printed by `printenv`, or
    a file that is not JSON: say what you found and where the reports go now. Change
    nothing and ask nothing. `localhost` with the same port is this portal.
  - **All five are there with these values:** say nothing.
  - **Otherwise** some or all are missing, and no other address is named: show the
    missing ones, and ask whether you may add them. On a no, add nothing.
- **The tab's title,** once for the machine: in Windows Terminal, "Suppress title
  changes" is turned off for the profile, under Settings, the profile, Advanced.
- **Telegram** is off for a new project. Its switch is on the project's Activity page.
