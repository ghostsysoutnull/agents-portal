# Design part 16: the setup guide

Status: agreed on 2026-12-08, with AP-28. The human chose three
things that day, after a review of epic 7, "Setup by agents": the Projects page is built
before the check, the portal serves the guide at an address, and in a repository that
already has some of what setting up writes, the agent adds the portal's entries and
stops only where they clash. A reviewer checked the rules the same day, before any
code, and three were changed: the registration's address, telemetry that goes
elsewhere, and what step 1 checks. Built the same day, with AP-28: the address and the
guide's text. A tester's trial with real sessions added one rule: what a setup that
stopped half way leaves, and how it is taken up again. Changed the same day, with
AP-197: the registration is written before the project is created, so that a refused
registration leaves nothing behind, and the guide says that you must be at the session. Changed on
2026-12-09, with AP-228: the guide installs the worktree script in step 8, and step 9
tells the human what it said, the command that makes a worktree and where a project
names its own steps. The check, AP-29, is not made yet.

How an agent puts a new repository on the portal. [The API and the tools](api-and-mcp.md),
"Setting up a repository", lists what setting up writes. This part says where the agent
reads how, what it does step by step, and what it does with what is already there.

## What you do

You say one line to an agent in the repository, in Claude Code:

> Run `curl -s http://127.0.0.1:4270/setup` and follow it.

You stay at the session while it works: Claude Code asks you before the agent writes
`.mcp.json`, the file that gives the repository's agents the portal's tools, and before
it writes under `.claude/`. With nobody to answer, Claude Code refuses the first
write, and the agent leaves nothing behind. "The check" below has what was seen of
sessions with nobody at them.

The agent sets the repository up and tells you what it did. Three steps stay with you,
as before, and the agent names the ones that are still open:

- **Approve the portal's tools.** Claude Code asks once, in the next session you start
  in the repository. A session that ran before setting up does not see the tools.
- **Telemetry,** once for the machine. The agent reads your own Claude Code settings,
  in its last step, after everything is written:
  - **An address that is not this portal's,** in the settings or in the shell's
    `OTEL_EXPORTER_OTLP_ENDPOINT`, or a file that is not JSON: it says what it found
    and where the reports go now, changes nothing and asks nothing. Claude Code sends
    its reports to one address only, so a change here would cut off whatever gets them
    today.
  - **The six settings are there, with this portal's address:** it says nothing.
  - **Otherwise** some or all of the six are missing, and no other address is named:
    it shows the missing ones and asks whether it may add them. On a no it adds
    nothing, and the setup is done all the same. A machine with no settings file, and
    one that got five of the six before the sixth was added, are both this case. The
    sixth, `OTEL_LOG_USER_PROMPTS`, makes Claude Code send the text of the prompts and of
    the model's answers; the portal keeps only the time of a prompt.
- **The status line,** once for the machine, with AP-265. The agent reads `statusLine` in
  your own settings: with none it asks whether it may write a small script and name it;
  with a script it can read it shows the lines that send the share of the context used
  and asks whether it may add them; with anything else it says what it found and changes
  nothing. The lines send a share only when it changes. [Human and
  context](human-and-context.md), "Setting up", has them.
- **The tab's title,** once for the machine: "Suppress title changes" in Windows
  Terminal. The agent cannot see it, so it only says so.

Then you start a new session there and type `/lead`.

## The address

`GET /setup`, at the root, beside the pages. It is not under `/api`, whose answers are
JSON.

- **It answers the guide as plain text,** `text/plain; charset=utf-8`, with 200. The
  text is written as Markdown.
- **The portal fills in two things** before it answers: its own address, which is
  `http://127.0.0.1:` and the port it listens on, and its own folder, the one its code
  runs from, with no slash at its end. So the guide holds commands the agent can run as
  they are, and a second portal on another port serves a guide for itself.
- **The files come from that folder,** not from an address: the agent copies the skills
  from `{folder}/templates/skills/`, and runs the repository script from there. The
  portal answers only its own machine, so its folder is always on the agent's machine.
  This also settles what "the portal's own folder" means in step 4 of setting up: the
  folder of the portal that runs, which the guide names.
- **The MCP registration is in the guide's own text,** with this portal's address in
  it. The agent does not copy `templates/mcp.json`, which names port 4270 always: a
  guide from a second portal would then register the repository on the real one. The
  settings are read from `{folder}/templates/settings.json`.
- **The guide is one doc of this repository,** `docs/setup/setup-guide.md`, with
  `{portal}` and `{folder}` where the two go. The portal fills in these two and no
  other word in braces: `{key}` stays for the agent. The portal reads the doc at each
  request, so the guide is always the one of the code that runs.
- **In a command, the folder stands in double quotes,** so a folder with a space in its
  name works.
- **It takes no project and changes nothing.**
- **When the doc cannot be read,** the portal answers 500 with a refusal in JSON, as
  every refusal is, in one line that names the file, and logs it.
- **What it costs:** one read of one file for each request, and no read of the record.

## What the guide tells the agent

In this order. The agent checks everything before it writes anything: steps 1 to 3
write nothing.

1. **Check the place.** It is at the top of a git clone, and `python3` is 3.9 or
   newer: the two scripts of `/lead`, the repository script and the worktree script need it. When either
   fails, the agent stops, writes nothing and says which. Git's version is not checked
   here: the repository script checks it in step 7, and the sessions work without that
   script.
2. **Find the project.**
   - **Set up before:** `.mcp.json` has a server `agents-portal` whose address is this
     portal's and ends in `/mcp/{key}`. The project is `{key}`, and the agent sets the
     repository up again: it brings the skills and the scripts to those of the portal
     that runs, and adds the settings that are missing. It reads
     `GET /api/projects/{key}` first. When the portal does not have that project, it
     asks whether the registration is from a setup of this repository that stopped
     half way: on a yes it asks for the project's name, when it has none, and creates
     the project in step 5; on a no it is a clash. When the portal has the project and
     the repository has no `/lead` skill, the setup never ended, and another
     repository may have taken the key since: the agent says the project's name and
     asks whether it is this repository's, and a no is a clash. A key in your request
     that is not `{key}` is a clash too.
   - **New:** `.mcp.json` is not there, or has no server `agents-portal`. The agent
     takes the key and the name from your request. What you did not give, it proposes
     from the repository's name, and asks you once. A key is 2 to 10 capital letters
     and digits, starts with a letter, and is in every work item's id for good, which
     is why the agent does not choose it alone. It reads `GET /api/projects` first,
     and proposes no key that is taken. When the key you gave is taken, it asks
     whether that project is this repository's, from a setup that stopped half way: on
     a yes it goes on and creates no project, on a no it asks for another key.
   - **This portal's address** is `http://127.0.0.1:` or `http://localhost:` and its
     port: the portal answers both.
3. **Look for clashes,** as "What is already there" below says. On one clash or more
   the agent stops, writes nothing, creates no project, and tells you each clash.
4. **Write the registration,** in `.mcp.json`, when it is not there yet. It is the
   first thing written, before the project is created, and it is the write Claude Code
   guards most. When it is refused, the agent stops, creates no project, writes no
   other file, and goes around the refusal by no other way: nothing is left behind, on
   the portal or in the repository. Until AP-197 the project was created first, and a
   refused registration left a project and skills that reached no portal.
5. **Create the project,** when the portal does not have it: `POST /api/projects` with
   the key and the name. When the portal refuses, the key was taken since step 2,
   and the project of that key is another repository's. The agent tells you, asks for
   another key, writes it into the registration in place of the first, and creates
   that project. With no other key, or with that write refused, it takes its server
   out of `.mcp.json` again when it can, and tells you whether the file still names
   the other repository's project. A setup that stopped between steps 4 and 5 leaves
   the key held by the registration alone, not by the portal: that is what step 2's
   question about the project's name is for.
6. **Write the other files:** the settings and the three skills with the two scripts
   of `/lead`. When a write is refused or fails, the agent stops, writes nothing more
   and tells you what is written and what is not. Asking again finds the registration
   and brings the rest.
7. **Install the repository script:** `python3 {folder}/templates/repository-script.py
   install`. When it refuses, the agent tells you its line and goes on: the sessions
   work without it, and the portal shows no commits of this repository.
8. **Install the worktree script,** since AP-228: `python3
   "{folder}/templates/worktree-script.py" install`, in the clone. It names the clone's
   main branch, copies the script into the clone's git folder, and makes the clone
   known to the portal: [worktrees](worktrees.md), "Where a clone is" and "The main
   branch". It prints one line. When the line says to name the branch with
   `--main-branch`, the agent asks you which branch new worktrees start from, as
   `origin/main` names one, and runs it again with `--main-branch` and your answer.
   Any other line that starts with "Refused", and a second refusal, the agent keeps
   for step 9 and goes on: the sessions work without the script, and the Worktrees
   page says how to make the clone known later. A repository with no commit yet has
   no branch to name: the agent does not ask, keeps the line, and says that `install`
   is run again once the repository has a commit.
9. **Tell the human:** the project's key and the address of its page, each file written
   or changed, what the repository script and the worktree script said, the command
   that makes a worktree, that a project names its own steps for a new worktree in
   `.agents-portal/worktree-steps.sh`, and the steps of yours that are open.
   Telemetry is looked at here, as "What you do" says. The agent also says so when
   `.gitignore` keeps a file it wrote out of git, and when
   `.claude/settings.local.json` sets `CLAUDE_CODE_DISABLE_TERMINAL_TITLE` to another
   value, which wins over the repository's.

The agent commits nothing. The files it wrote are yours to commit.

## What is already there

The agent adds the portal's entries and keeps all else. A clash is something of the
portal's own name that says another thing.

| What | Not there | There, and the same | A clash |
| --- | --- | --- | --- |
| `.mcp.json` | The agent writes it. | The other servers stay. | A server `agents-portal` that is not of the type `http`, or whose address is not this portal's with `/mcp/{key}` at its end, or names a project this portal does not have and you did not say to create. A file that is not JSON. |
| `.claude/settings.json` | The agent writes it. | The other keys and entries stay, and the agent adds the entries that are missing. | `CLAUDE_CODE_DISABLE_TERMINAL_TITLE` with another value. A file that is not JSON, or whose `env` is not an object, or whose `permissions.allow` is not a list. |
| A skill, `lead`, `handoff` or `retrospective` | The agent copies it. | Nothing is written. | A skill of that name that is not the portal's, or with no description. A command of that name in `.claude/commands/` or in a folder under it. |

- **A skill is the same** when each file of the template's folder is there with the
  same content. Other files in the skill's folder stay.
- **The settings only gain entries.** Setting up again takes none out.
- **A skill is the portal's** when the description at its top names the Agents Portal.
  An older one of the portal's is replaced by the one that runs, with the two scripts
  of `/lead`. That is how a repository set up before gets a newer skill.
- **A skill of the portal's that you changed is replaced too.** The agent names it in
  its last message, and git has what it was.
- **A clash is never mended by the agent.** It tells you the file and what it found.
  You change it, or say what to keep, and ask again.
- **The repository script has its own refusals,** such as a clone that keeps its hooks
  elsewhere. [Commits and pushes](commits-and-pushes.md) has them.

## What setting up leaves alone

- **`CLAUDE.md`.** No line is added that says to start with `/lead`. You type it.
- **Sub-agents and guidelines.** The developer, the reviewer and the others are this
  build's own way of working, and are not copied.
- **Telegram.** A new project's switch is off, until you turn it on at its Activity
  page.

## Where each fact was read

- **The pages are at the root and the API under `/api`:** `buildApp` in
  `src/api/app.ts`. The port is in the portal's settings, and `portalFolder` in
  `src/settings.ts` gives the code's folder; `src/main.ts` hands both to the guide.
- **The portal answers `127.0.0.1` and `localhost`:** `allowedHosts` in `src/main.ts`.
- **A key's form, and a taken key refused with 409:** `projectKey` in
  `src/api/fields.ts`, and `ProjectKeyTakenError`.
- **A project the portal does not have:** `GET /api/projects/ZZ` answered 404 with the
  projects that exist, on the running portal on 2026-12-08.
- **A second `install` of the repository script** writes the hook and the copy again and
  refuses nothing: `install` and `put_in_place` in `templates/repository-script.py`.
- **The templates are held equal to this repository's own skills** by
  `test/templates/lead-skill-files.test.ts`.
- **Not tried:** that Claude Code shows a repository's new MCP server only to a session
  started after it was written, and asks then. AP-29, the check, shows it.

## The check

AP-29, the check of the setup guide, is done on this machine, in another repository,
with the line above and nothing else.

- **Before it:** AP-18, the Projects page, so that the new project is seen on it.
- **It cannot show the telemetry step:** this machine has the first five settings already, and the sixth is added at AP-265.
  The check says so.
- **Tried on 2026-12-08,** with real sessions on a second portal and no human at
  them: a new repository was set up in 7 turns, one set up before came out with every
  file unchanged, a skill of the same name that is not the portal's stopped the setup
  with nothing written, and with no key given the session proposed one and asked.
- **Claude Code asks before an agent writes `.mcp.json` or under `.claude/`,** and
  before some of the commands. With no human to answer, each was a refusal, 3 in a
  run, and the setup stopped. How many prompts a human meets was not counted: AP-29
  counts them.
- **The check is not made with no human.** Of three runs on 2026-12-08 with nobody at
  the session and the write of `.mcp.json` allowed in advance by its path, the first,
  in the trial above, set the repository up, and how it wrote the file was not looked
  at. The other two, with AP-29, were refused that write as a sensitive file, and left
  a project and skills that reached no portal, which AP-197 mended. The guard is the
  human's to answer, so the human makes the check at a terminal.
- **A refused registration leaves nothing,** since AP-197: seen twice on 2026-12-08,
  with nobody at the session and no write allowed. The session tried the registration
  before any project, was refused, and stopped: no project on the portal, no file in
  the repository, and no other way tried.

## The work items

| Work item | What it gives |
| --- | --- |
| AP-28, the setup guide | The guide, its address `GET /setup`, and this design in the docs that name setting up. |
| AP-18, the Projects page | The list of all projects, as the portal's first page. Built before the check. |
| AP-29, the check of the setup guide | An agent in another repository sets it up from the guide alone. |
