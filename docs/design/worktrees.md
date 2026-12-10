# Design part 18: worktrees

Agreed on 2026-12-08, with AP-222, with the sample of the page. AP-224 built "The folder a session works in", and AP-225 the script's `list` and
`install`, where a clone is, the main branch and `clone-located`. AP-226 built the
Worktrees page with no button, and its address. AP-227 built "The
script"'s `make`, `bring-up-to-date` and `remove`, the address
`POST /projects/{project}/worktrees/reports` and the three worktree events. AP-228
built the setup guide's step that installs the script, this build's own steps,
`.agents-portal/worktree-steps.sh`, `install` that writes the main branch only when it
differs, `tools/portal-service.sh update` that runs the service's folder's `install`,
its refusal of a service's folder on a branch, and the removal of `tools/worktree.sh`.
AP-229 built the page's three buttons and their three addresses, the portal's stop of the scripts it runs, and the script's environment with `SSH_AUTH_SOCK` and `GIT_TERMINAL_PROMPT=0`. A reviewer read the whole of it with AP-237, on 2026-12-08, and its faults were
mended in making, removing, the refusals and the environment.

It says how to make what the [scope](../scope/scope.md) lists under "Worktrees": the
Worktrees page, the three buttons, the script for every repository, and what is
recorded. The words of the scope hold here: a worktree, the main folder, and a
project's main branch.

The sample of the page is [samples/worktrees-look.html](samples/worktrees-look.html).
The human agreed its look on 2026-12-08.

## The parts

| Part | What it does |
| --- | --- |
| The worktree script, `templates/worktree-script.py` | Every call of git for worktrees is in it: it lists a clone's worktrees, makes one, brings one up to date and removes one. |
| The portal | Runs its own copy of the script for the page and the API, adds what the record knows of sessions, records what was done, and serves the page. |
| The copy of the script in a clone | Does the same from the terminal, and tells the portal where the clone is. |
| The `lead` call | Carries the folder the session works in. |

**One script does the work for the page and for the terminal,** so both do the same and
refuse the same. The portal runs the copy in its own `templates/` folder, which is
always the copy of the code it runs. It never runs the copy in a clone.

**What was read or tried for this design,** on this machine, with git 2.53.0:

- **The portal runs no program today.** Nothing under `src/` uses `child_process`.
- **The portal listens on `127.0.0.1` only:** `HOSTNAME` in `src/main.ts`.
- **The running portal's own `PATH` starts with npm's and nvm's folders,** and its
  environment holds npm's own values: read by the reviewer in the process's
  environment. So the portal hands the script an environment of its own: "The
  environment" below.
- **`git ls-remote origin` answered with that environment,** through the credential
  helper this machine has. A fetch from the service itself was not tried.
- **`git worktree list --porcelain`** names the main folder first, then each worktree,
  with `branch`, or `detached` for one with no branch, `locked` for a locked one, and
  `prunable` for one whose folder was deleted by hand. A worktree in the middle of a
  rebase is `detached`.
- **What the main folder's branch follows is no sure sign of the main branch.**
  `@{upstream}` gives `origin/main` here. After `git remote add` and a push with no
  `-u` it gives nothing, though the remote has the branch. With the main folder
  switched to another branch it gives that branch's.
- **A value of the clone's git config is read from each of its worktrees.**
- **Each worktree has a `FETCH_HEAD` of its own,** in its git folder, written by a
  fetch run there.
- **`git status` locks and writes a worktree's index** unless it is run with
  `--no-optional-locks`: `git help status`, "Background refresh".
- **`git status --porcelain --untracked-files=all --ignored=matching`** writes one
  line for each new file, and one for each top entry that git ignores, such as
  `!! node_modules/`, or each file that a pattern matches alone, such as
  `!! src/deep/b.log`. The lines of ignored entries start with `!!`. With `--ignored` alone it writes one line for each ignored file:
  4,334 lines in this build's folder, against 2. Tried in a scratch repository and in
  this build's folder.
- **Git gives a folder with every symbolic link followed:** `git worktree list` and
  `git rev-parse --show-toplevel`, run through a link to a clone, print the clone's
  real folder.
- **A rebase that meets a conflict** exits 1. `git rebase --abort` then leaves the
  worktree on its branch, at the commit it had, with nothing uncommitted.
- **`git worktree add` that is cut short** after git wrote the worktree and before the
  files are there leaves a worktree in which every file reads as deleted. Tried again
  with AP-237: stopped with SIGTERM, git deletes the worktree and its folder itself and
  keeps the new branch; killed with SIGKILL, it leaves the worktree locked
  "initializing", which `git worktree remove --force` refuses and
  `git worktree remove -f -f` removes.
- **`git worktree remove` with no `--force`** refuses a worktree with a changed or a new
  file, and one that is locked. It removes the files that git ignores without asking.
  For a worktree whose folder is gone it forgets that one alone.
- **`git worktree add` on a branch that another worktree is on** fails, and
  **`git branch -D`** refuses a branch that a worktree is on.
- **`git worktree remove` refuses a worktree with a submodule set up,** even with
  nothing changed: "fatal: working trees containing submodules cannot be moved or
  removed", ending with 128. It refuses when the folder of a submodule in the index
  holds a `.git`, a file or a folder, or when the worktree's own git folder holds
  `modules`: `git submodule update --init` writes such a file and `modules`, a
  submodule cloned by hand such a folder, and `git submodule deinit` leaves `modules`.
  A worktree whose submodules were never set up is removed. Tried in a scratch repository on 2026-12-08, with AP-237.
- **A push to the main branch moves it as the clone has it** and writes its reflog,
  "update by push", and no `FETCH_HEAD`: `git push origin HEAD:main`, tried in a
  scratch repository on 2026-12-08, with AP-237.

## Where a clone is

- **The portal learns it from the script's `install`,** run in the clone. `install`
  sends the main folder: the first folder that `git worktree list --porcelain` names.
  It sends its whole path, with every symbolic link followed.
- **`POST /projects/{project}/clone`** takes `folder`, and `session` if there is one.
  `folder` is text that starts with `/` and has no line break and no NUL character,
  as `lead` takes it: AP-224's `folder` field gains the NUL. Anything else is refused
  with 400.
- **A `session`** is checked as when a work item is created: an unknown one is
  refused with 404, an ended one with 409, and a call names a live or a dead one, which
  records its sign of life, refused calls included, as every call that names a
  session. An unknown project is refused with 404. Both are checked before the script
  runs.
- **The portal runs the script's `list` there,** its own copy, in that folder, with
  the environment below, and stops it after 20 seconds with every program it started.
  When `list` succeeds and names that folder as the main folder, each with every
  symbolic link followed, the portal adds `clone-located` with `folder` as `list`
  names it. So `/x/clone/`, `/x/clone` and a link to it are one clone. Otherwise it refuses with 409 and adds nothing:
  - a folder that is not there, or is not a folder: "{folder} is not there.";
  - a `list` that names another main folder: "{folder} is not the main folder of its
    clone: {main} is.";
  - a `list` stopped at its limit: "The worktrees there could not be read within 20
    seconds.";
  - any other failure: the script's line, such as `list`'s own refusals: "{folder}
    is in no git clone." and "A bare clone has no main folder."

  It answers 200 with `clone`: `folder` and `mainBranch`, as `list` has them.
- **The portal takes the folder at the caller's word.** It does not check that the
  clone is this project's repository. It answers on this machine alone, to its one
  human.
- **Sent again with the folder the portal has,** it adds no event and is answered as
  any other. The portal judges it when `list` has ended, so two calls with one folder
  at once add one event.
- **A project has one clone,** as for [commits and pushes](commits-and-pushes.md). A
  second `install`, from another clone, moves the project to that clone.
- **A bare clone has no main folder.** `install` refuses it.

## The main branch

- **`install` names it once,** and keeps it in the clone's git config, as
  `agents-portal.mainBranch`: `origin/main` in this build. Every worktree reads it
  there. The script reads it for each run, and never works it out again.
- **`install` takes the first of these that holds:**
  1. what `--main-branch` names, such as `--main-branch upstream/trunk`;
  2. what the config has already;
  3. the branch that the main folder's branch follows;
  4. the branch with the name of the main folder's branch on the clone's remote, when
     the clone has one remote alone and that remote has it, as the clone knows it, in
     `refs/remotes/`: `install` fetches nothing;
  5. the main folder's own branch, in a clone with no remote.
- **With none of them, `install` is refused,** and says to name the branch with
  `--main-branch`.
- **`install` says which branch it took,** and the page names it above the table.
- **A main branch on a remote is fetched** before a worktree is made or brought up to
  date. A main branch of the clone alone is not.

**Behind** counts the commits of the main branch that the worktree's commit does not
have, as the clone has the main branch now. `list` fetches nothing.

**Not pushed** counts the commits of the worktree's commit that no branch of a remote
has: `git rev-list --count <commit> --not --remotes`. The scope's "Link to code" counts
them so, and so does the Project page.

**A clone with no branch of a remote,** under `refs/remotes/`, has every commit not
pushed: a clone with no remote, and one whose remote was never fetched or pushed. There,
and only there, a removal is refused for the commits that the main branch does not
have, with its own line in "The rules of a refusal". The column still counts as above.

**When the clone last fetched** is the newest change of a `FETCH_HEAD`, of the clone's
git folder or of a worktree's, by the machine's clock. With no such file it is not
known. A push moves the main branch without a fetch, so behind may be counted against
a main branch newer than the last fetch. The line says when the clone last fetched,
and that is what it is.

## The project's own steps

- **A project names its steps in one file of its repository:**
  `.agents-portal/worktree-steps.sh`. Git tracks it, so each worktree has its own copy,
  as its commit has it.
- **The script runs it with `bash`, in the worktree's folder,** after a worktree is
  made and after one is brought up to date. With no such file there are no steps.
- **The script stops the steps after 10 minutes,** with every program they started,
  and they count as failed. An exit other than 0 counts as failed too. They get no
  input.
- **Steps that failed leave the worktree as it is.** The answer has the last 20 lines
  they wrote. Bringing the worktree up to date runs them again.
- **This build's file** installs the dependencies when `package-lock.json` changed, as
  `install_dependencies` in `tools/portal-places.sh` does today. It loads nvm itself.
  It runs with `set -eo pipefail`, sources `tools/portal-places.sh` from the folder it
  runs in, the worktree's, which sets names, reads git for them, and defines
  functions, and calls `install_dependencies` with that folder, so the service's
  script and the steps install alike. It fails as that function fails: nvm not
  there, or `npm ci` failing. nvm loads and `nvm use` finds npm with the portal's
  environment: tried by the reviewer of AP-228 on 2026-12-09, with `env -i` and
  `setsid`. A commit that changes only this file does not restart the portal:
  `.agents-portal/` joins the folders that the service does not run.
- **Steps that need a program outside the `PATH` below** set it themselves, as this
  build's file loads nvm. Run from the terminal they get its `PATH`, and from the page
  they do not.

**The environment.** The portal runs the script with `HOME`, `USER` and `LANG` as it
has them, `SSH_AUTH_SOCK` when it has one, so that a key held by an SSH agent reaches a
remote, `GIT_TERMINAL_PROMPT=0`, `PATH` as `/usr/local/bin:/usr/bin:/bin`, and nothing
else. It starts it in a session of its own, with no terminal, so that neither git nor
ssh can ask for a password: a remote that would ask fails at once, with git's line. A
credential helper with a window of its own is not stopped so, and the fetch's limit of
2 minutes bounds it. The portal's service usually has no SSH agent, and there a remote
over SSH needs a key that ssh reads without one. When the portal stops, Ctrl+C in its
terminal included, it stops each script it runs with every program it started, as at
its limit: a script in a session of its own would otherwise go on. On SIGINT, SIGTERM
or SIGHUP, as when its terminal is closed, it refuses every new call that would run
the script, with 409 "The portal is stopping.", sends SIGTERM to the group of each
script it runs, `list` included, waits until each group has ended, 5 seconds at most,
sends SIGKILL to the groups left, and then ends as the signal ends it with no
handler, so that systemd reads a stop as it does today. A second signal meanwhile
changes nothing. With no script running it ends at once. A fetch run so, as the
service runs it, with this environment and no terminal, reached `origin` on GitHub:
tried on 2026-12-09 with `systemd-run --user --wait --pipe`, `env -i` and `setsid git
fetch --dry-run origin`, which ended with 0. `origin` is public, so this tried the
way out, not credentials: a private remote through a credential helper is not tried.
The steps get the same. From the terminal, the script and the steps get what the
terminal has. The script runs git itself with `LC_ALL=C`, so that git's messages,
which it reads, are in English whatever `LANG` is.

## The script

`templates/worktree-script.py`, for Python 3.9 or newer, as the repository script. It
has five commands. Each writes one JSON text for the portal with `--json`, and lines
for a human without it.

**A name** is what a worktree is called: lower-case letters, digits and dashes, from 1
to 40 characters, starting with a letter. Its folder is beside the main folder, named
after the main folder and the name, and its branch has the name. A worktree has a name
when its folder fits one, whatever branch it is on.

**Its own folder in the clone** is `agents-portal-worktrees`, in the clone's common git
folder, which all worktrees share. It holds the copy of the script, `worktree.py`, the
file `lock`, and a file `NAME.making` while a worktree is being made.

**One change at a time for a clone.** `make`, `bring-up-to-date` and `remove` hold
`lock` alone for their whole run, from the page and from the terminal alike. A run that
finds it held waits 2 seconds at most, then is refused with "Another worktree of this
clone is being changed." The wait lets a `list` that holds it for a moment go by.
A run that was cut short holds nothing: the lock goes with its process.
A change reads its arguments and finds the clone first, so the usage, "{folder} is in
no git clone." and "A bare clone has no main folder." come before the lock. Then it
takes `lock`, before any other check, and makes the script's own folder when it is not
there. It tries to take it without waiting, again every 100 milliseconds, for 2
seconds. A `list` holds `lock` shared only for its one try, so lists one after another keep a change out
only if they come faster than that for 2 seconds.

**Git that others run is not under the lock:** a session's own fetch or rebase, or
`tools/portal-service.sh update`. A run that meets git's own lock of a ref fails with
git's line, and a second try gets by, unless a git that was killed left its lock file:
git's line names the file.

**Where git runs.** What git does to the clone, its list of worktrees, the fetch,
the making and the removing of a worktree, `git branch -D` and the config, runs in the
main folder, whatever folder the script was started in. The rebase, the status and the
files in conflict are read or done in the worktree. A removal started inside the
worktree it removes would otherwise leave its branch: once git has removed the folder
it runs in, `git branch -D` there fails with "Unable to read current working
directory". Tried on 2026-12-09 in a scratch repository.

**A program that the script stops at its limit,** the fetch after 2 minutes or the
steps after 10, is stopped with every program under it: the script finds them by their
parent, with `ps -eo pid=,ppid=`, once, sends each SIGTERM, and SIGKILL to those of
the same ones still there after 5 seconds: once git has ended, its ssh has another
parent, and a second search would miss it. A program started between the search and
the signal is missed. Stopping git alone is not enough: a `git fetch` over an ssh that hangs, sent
SIGTERM or SIGKILL, ends and leaves its ssh running. Tried on 2026-12-09 in a scratch
repository, with `GIT_SSH_COMMAND` set to a script that sleeps. The fetch and the
steps stay in the script's own process group, so Ctrl+C at the terminal, and the
portal stopping the script's group, reach them too, and ssh can still ask for a
passphrase at the terminal.

**What the portal reads of a run.** With `--json`, a run writes one JSON text on its
standard output: when it succeeds, it ends with 0 and writes its answer; when it is
refused, it ends with 1 and writes `refusal`, its line. Any other end, or a text that
is not JSON, is a failure: the portal's line is "The worktree script failed:" and the
last line it wrote on its error output. In the script's JSON, none is `null`.
A run of git that fails is a failure, never a refusal: "{folder} is in no git clone."
stands only when git says so, and "The main branch {branch} is not there" only when
git answers that the branch is not there. Without
`--json`, a refusal goes to the error output, as the repository script's does.

**`list`** changes nothing. It runs git with `--no-optional-locks`, its list of
worktrees as `git worktree list --porcelain -z`, and git's status as
`git status --porcelain -z --untracked-files=all --ignored=matching`: with `-z` a path
comes as it is, where without it a path with a space, a quote or a letter outside
ASCII comes quoted. It needs no main
branch named: with none it lists the worktrees all the same. It answers with:

- **`clone`:** `folder`, `mainBranch` or none, `lastFetch` or none, and `changing`,
  true while a change holds `lock`. `list` learns it by trying to take `lock` shared,
  without waiting, and lets it go at once: a change holds it alone, so another `list`
  at the same moment does not read as a change. With no `lock` file it is false.
  `lastFetch` is a time in UTC, to the whole second, such as `2026-12-08T20:31:07Z`.
- **`worktrees`,** the main folder first, then the others by folder. Each has:
  - `folder`, and `name` when the folder fits one;
  - `main`, true for the main folder;
  - `branch`, or none, and `head`, the first seven characters of its commit;
  - `behind`, or none when no main branch is named or it is not there;
  - `notPushed`, which needs no main branch;
  - `notCommitted`: how many files are changed or new there, one for each entry of
    git's status that does not start with `!!`, with every new file an entry of its
    own;
  - `ignored`: the first 10 entries that git ignores there, and `ignoredCount`;
  - `upToDateRefusal` and `removeRefusal`: the line the script would refuse each
    with, or none. "The rules of a refusal" below has them.
- **A worktree whose folder is gone,** or that git's list marks `prunable` while its
  folder is there, such as one whose `.git` file was removed, is listed with `gone`,
  and nothing that is read from its folder. Only one whose folder is really gone is
  removed: git refuses to remove one whose folder is there, even with `-f -f`, and
  `git worktree prune` forgets it, tried on 2026-12-09 in a scratch repository. For
  that one both refusals are "Git no longer reads {folder} as a worktree: {git's
  reason}. Look at it, then mend it or remove it at the terminal.", in place of the
  rows after the first three. A worktree whose `.git` file is broken is read the same
  way, with git's line as the reason: git does not mark it `prunable`, and
  `git worktree prune` does not forget it. Its `folder`, `name`, `branch`, `head` and `notPushed` come from
  git's list of worktrees and from the clone.
- **`.claude/settings.local.json`, when the script copied it and git does not ignore
  it,** is not counted in `notCommitted`. It is named in `ignored`, and goes with the
  folder. The script copied it when the worktree's own git folder, which
  `git rev-parse --absolute-git-dir` names there, holds the file
  `agents-portal-settings-copied`, and the settings file's SHA-256 is the one that file
  holds. The script writes the mark before each copy, with the SHA-256 of the main
  folder's file, so a mark with no settings file beside it means nothing, and the next
  copy writes it anew. A settings file changed since the copy is
  the human's own, and counts as any file. `git worktree remove` deletes the
  worktree's git folder, and the mark with it, so a worktree made anew under the same
  folder has none: tried on 2026-12-09 in a scratch repository.

**`make NAME`:**

1. **It checks** the name, the main branch, and the rules of a refusal for making.
2. **It fetches** the main branch's remote, when it is on one. A fetch that is not
   done after 2 minutes is stopped. A fetch that fails ends the run, with nothing
   changed.
3. **It writes `NAME.making`,** then makes the worktree on a new branch that starts at
   the main branch and follows it, then removes `NAME.making` before anything else.
   When git fails to make it, `NAME.making` stays, and the next `make NAME` deletes
   it, as git left no worktree locked "initializing".
   The making is `git worktree add --track -b NAME {folder} {main branch}`, or
   `git worktree add {folder} NAME` for a branch that is there already. A main branch
   of the clone alone is followed too: git writes `.` as the branch's remote. Tried on
   2026-12-09 in a scratch repository.
4. **It goes on as `bring-up-to-date` does,** from its step 3.

**A branch of that name that is there already** and that no worktree is on is taken
over: the worktree is made on it, and step 4 brings it up to date. It is what
`tools/worktree.sh` did, and it is how a branch left by a removal that was cut
short is used again.

**A conflict when a branch is taken over:** with `--undo-conflict`, which the portal
passes to `make` too, the run undoes the worktree it made, though not its fetch. It runs `git rebase --abort`, then
`git worktree remove` of the worktree it made, which holds nothing uncommitted then,
and the branch stays as it was. It is refused with the files in conflict, and the line
ends with "Make it at the terminal to settle the conflict there.", as "A conflict in
step 3" below writes it. Nothing is recorded,
and nothing is left. When git refuses that removal, as for a file that a hook of the
project wrote, the run fails with git's line: the worktree stays on its branch, the
page lists it, and nothing is recorded. From the terminal, the worktree is made: the
script tells the portal `made`, with `steps` as `none`, then stops at the conflict as
`bring-up-to-date` does, and adds "Then bring it up to date: that copies the approval
of the portal and runs the steps." It writes the Made line, then the line of the
conflict stopped there, then that one, and ends with 1. With `--json` and no
`--undo-conflict`, a conflict stopped there, in making or in bringing up to date, is
written as a refusal with the line of a conflict stopped there.

**A making that was cut short** left `NAME.making`. The next `make NAME` looks at it
before the row "A folder of that name is there" of the refusals:

- when git's list has a worktree of that name locked "initializing", it is refused,
  and changes nothing, as below. A making killed during `git worktree add`, or with
  the machine down, leaves this;
- otherwise it deletes `NAME.making` and goes on with the rules of a refusal: with no
  worktree and no folder of that name, it makes the worktree. A making stopped with
  SIGTERM leaves this, as git deletes its own worktree. A worktree made since by hand
  under that name, or one whose making was killed after git finished, meets "{folder}
  is there already."

The line of the refusal: "A making of {name} was cut short: look at {folder}, then
remove it with git worktree remove -f -f {folder} before you make it again."

The script never removes with `--force`: what a making left may have become a worktree
that holds work.

**`bring-up-to-date NAME`:**

1. **It checks** the rules of a refusal for bringing up to date.
2. **It fetches,** as `make` does.
3. **It writes the branch's commits that the main branch lacks anew on the main
   branch,** with `git rebase {main branch}` in the worktree.
4. **It copies `.claude/settings.local.json`** from the main folder, when the main
   folder has it and the worktree does not. It writes the mark, then the copy under
   another name in the worktree's own git folder, then renames it into the worktree,
   so a run cut short leaves no new file among the worktree's files. It holds the
   approval of the portal's MCP server.
5. **It runs the project's own steps.** From the terminal without `--json`, they write
   to the terminal as they run. With `--json` the script keeps what they write, and
   `stepsOutput` holds the last 20 lines of their standard and error output together,
   in the order written, when they failed.
6. **It looks for the portal's registration** in the worktree's `.mcp.json`. Without
   it the answer has a `warning`: "This worktree has no registration of the portal:
   commit .mcp.json and .claude in the main folder, push them, and bring this worktree
   up to date."

**A conflict in step 3:** from the terminal, the script stops there and says how to go
on, with `git rebase --continue` or `git rebase --abort`. With `--undo-conflict`, which
the portal always passes, it runs `git rebase --abort`, and the run is refused with
the files in conflict. The portal passes it to `make` and to `bring-up-to-date`.
A rebase that meets a conflict ends with 1 with a rebase under way, a `rebase-merge`
or `rebase-apply` in the worktree's git folder, and `git diff --name-only
--diff-filter=U -z` then names the files in conflict: tried on 2026-12-09 in a scratch
repository. A rebase that ends otherwise is a failure, with git's line: a `pre-rebase`
hook that refuses ends it with 1 with no rebase under way, tried the same day. The
files are written one after another with ", ", the first 10 alone and then "and {n}
more". The lines:

- stopped there: "The branch {name} does not fit on {main branch}, in {files}. Settle
  it there with git rebase --continue, or undo it with git rebase --abort.";
- undone, for bringing up to date: "The branch {name} does not fit on {main branch},
  in {files}. Bring it up to date at the terminal to settle the conflict there.";
- undone, for making: the same, ending "Make it at the terminal to settle the conflict
  there."

A bring-up-to-date stopped at a conflict reports nothing to the portal, and ends with
1: the worktree was not brought up to date.

**`remove NAME`:**

1. **It checks** the rules of a refusal for removing, submodules among them. It
   fetches nothing.
2. **It deletes `.claude/settings.local.json`** when the script copied it and git does
   not ignore it.
3. **`git worktree remove`,** with no `--force`. When git refuses, the script copies
   the settings file again from the main folder, as `bring-up-to-date` does, and the
   run fails with git's line. When the main folder no longer has it, nothing is
   copied, and the run fails all the same: the worktree is left without it until it is
   brought up to date. When git ends with a failure, the script reads git's list
   again first: a worktree no longer in it was forgotten, though git could not delete
   its whole folder, as for a file it may not delete. The run then goes on to step 4
   as removed, and adds the warning "Git could not delete all of {folder}: {git's
   line}. Delete what is left by hand."
4. **`git branch -D`** for the branch.

With the folder gone, step 3 forgets that worktree. With no worktree and a branch of
that name that no worktree is on, steps 2 and 3 are left out, and step 1 checks only
the commits not pushed.

**`install`** does these steps in this order, and stops at the first that fails:

1. **It reads the registration from `.mcp.json`** at the top of the folder it runs in,
   as the repository script does, and refuses as it does without one.
2. **It finds the main folder,** and refuses a bare clone.
3. **It names the main branch** and writes it in the clone's config. A branch that
   `--main-branch` names and the clone does not have is refused: "The branch {branch}
   is not there." The main branch is on a remote when its first part, before `/`, is
   a remote of the clone.
4. **It copies itself to `worktree.py`** in the script's own folder: under another
   name first, then renamed. Run again, it writes the copy anew.
5. **It sends the clone's main folder to the portal,** and waits 30 seconds at most,
   more than the portal's 20 for `list`.

It prints "OK: the portal knows this clone at {folder}, and its main branch is
{branch}.", or a line that starts with "Refused" and says why: the portal's refusal, or
the step that failed. A step that fails leaves what the steps before it wrote, and
`install` run again writes each anew. When the portal does not answer, it prints
"Installed. The portal did not answer: run install again when it runs.", and the
portal does not know the clone. It does not need the repository script, and works in a
clone that keeps its hooks elsewhere. It takes `--main-branch` alone, and ends with 0
when it printed "OK" or "Installed", and with 1 when it was refused.

**From the terminal** a worktree is made with:

```
python3 "$(git rev-parse --git-common-dir)/agents-portal-worktrees/worktree.py" make NAME
```

**What a run of the three writes.** Each takes NAME, then any of `--json`,
`--undo-conflict`, `--asked` and `--session N`, in any order. Anything else prints the
usage, as for `list`.

- **It ends with 0** when the worktree was made, brought up to date or removed, with
  steps that failed too, and **with 1** when it was refused, a conflict included, or
  when git failed.
- **With `--json`,** making and bringing up to date answer with `worktree`, as `list`
  has it after the run, `steps`, which is `none`, `ran` or `failed`, `stepsOutput`
  when they failed, and `warning` when there is one. Bringing up to date adds `from`
  and `to`, the first seven characters of the commits it was at before and after.
  Removing answers with `removed`: `name`, `branch`, and `head` as it was before.
- **Without it,** a run writes these lines on its standard output:

| Run | The line |
| --- | --- |
| Made | "OK: the worktree {name} is made at {folder}, on its branch {name} at {head}." and "Start a session there with: cd {folder} && claude", the folder quoted as `startCommand` quotes it: bare only with letters, digits, `/`, `.`, `_` and `-`, where Python's `shlex.quote` leaves more bare |
| Brought up to date | "OK: the worktree {name} is brought up to date, from {from} to {to}.", or "OK: the worktree {name} was up to date already, at {head}." when the two are the same |
| Removed | "OK: the worktree {name} and its branch are removed.", or "OK: the branch {name} is removed. It had no worktree." |
| Steps that failed, after the line above | "Its steps failed: they ended with {code}.", "Its steps failed: they were stopped after 10 minutes." or "Its steps failed: they could not be started: {why}." |
| A warning, after the lines above | the warning's line |

  A refusal goes to the error output, as for `list`, and so do the lines about the
  portal below.
- **`--asked`** leaves out both the question to the portal and the report to it, and
  the line of a missing registration. The portal passes it: it checked the sessions
  itself, and records the event itself.
- **`--session N`** takes a whole number above 0; anything else prints the usage.

**The rules of a refusal.** They are checked in the order of the table, and the first
that holds gives the line. The page and the terminal both show it.

| Refused when | For | The line |
| --- | --- | --- |
| No main branch is named in the config | all three | "No main branch is named: run install." |
| The main branch that the config names is not there | all three | "The main branch {branch} is not there: run install again with --main-branch." |
| The worktree is the main folder | all three | "The main folder is not changed." |
| The text is no name, or is the name of the main branch, its last part, such as `main` for `origin/main` | all three | "A name is lower-case letters, digits and dashes, and not the main branch's." |
| `NAME.making` is there, and git's list has a worktree of that name locked "initializing" | all three | "A making of {name} was cut short: look at {folder}, then remove it with git worktree remove -f -f {folder} before you make it again." |
| A worktree of that name is there, with its folder gone | making | "The worktree {name} is there, with its folder gone: remove it first." |
| A folder of that name is there | making | "{folder} is there already." |
| A branch of that name is in use by another worktree | making | "The branch {name} is in use by the worktree at {folder}." |
| No worktree of that name is there, and for removing no branch of that name either | the other two | "There is no worktree {name}." |
| No worktree of that name is there, and its branch is in use by another | the other two | "The branch {name} is in use by the worktree at {folder}, which is not changed." |
| The worktree is locked | the other two | "It is locked: unlock it with git worktree unlock." |
| Its folder is gone | bringing up to date | "Its folder is gone: remove it." |
| A rebase is under way in it | the other two | "A rebase is under way there: finish it with git rebase --continue, or undo it with git rebase --abort." |
| It has no branch | the other two | "A worktree with no branch is not changed." |
| It is on another branch than its name | the other two | "It is not on its branch {name}." |
| `notCommitted` is not 0 | the other two | "1 file there is not committed.", or "{n} files there are not committed." |
| With a branch of a remote in the clone, `notPushed` is not 0; with none, the main branch lacks a commit of it, and {n} counts those | removing | "1 commit of {branch} is not pushed.", or "{n} commits of {branch} are not pushed." |
| A submodule is set up in it: the folder of a submodule in its index holds a `.git`, or its own git folder holds `modules` | removing | "It holds submodules, which git does not remove: remove it at the terminal with git worktree remove --force once its work is saved." |

The row of submodules, and the row of a making cut short for the other two, come with
AP-227, the script that makes and removes, in the script's refusals and in `list`'s
refusals alike. So the page shows no "can be removed" where the script refuses, and a
worktree that a killed git left locked "initializing" reads as a making cut short,
not as locked.

A worktree with no name, other than the main folder, has, for both, "This worktree was not made under a name.", in
place of the rows after the first three. A worktree whose folder is gone passes the rows
that read its folder, the rebase, `notCommitted` and submodules, for removing: removing
forgets it.

**What a run that stops part way leaves.** The portal restarted, the portal stopped
the script at its limit, or the machine went down:

- **During the fetch, the copy or the steps:** the worktree is whole. Bringing it up to
  date goes on.
- **During the making:** `NAME.making`. Stopped with SIGTERM, git deleted what it
  wrote, and the next `make NAME` makes it. Killed, or with the machine down, git left
  the worktree locked "initializing": the page lists it as locked, and `make NAME` is
  refused until it is removed at the terminal, as above.
- **During the rebase:** a rebase is under way there. The page shows the worktree with
  that line, and it is settled at the terminal.
- **During the removing, after the worktree and before the branch:** a branch that no
  worktree is on. The page does not list it. `remove NAME` deletes it, and `make NAME`
  takes it over.

A portal that restarts during a run from the page ends the page's call at once, with
no answer. The page says "The portal has not answered. Reload to see how it stands.",
as at its own limit.

**From the terminal, the script asks the portal first** whether a live session works in
the worktree, before it brings it up to date or removes it: it reads
`GET /projects/{project}/sessions`. With one there, it refuses as the page does. When
the portal does not answer within 5 seconds, it says "The portal did not answer: a
session at work there is not seen." and goes on. The portal passes `--asked`, having
checked itself. That address answers every session of the project, each with `state`,
`live`, `dead` or `ended`, and `folder` and `name` when it has them: read in
`src/api/session-addresses.ts` and `src/record/sessions.ts`. A session works there
when its `state` is `live` and its `folder`,
with every symbolic link followed where it is there, is the worktree's folder, as on
the page; the line is the one of "A session at work" below. The script asks after the
lock is taken and the rules of a refusal pass, and before the fetch, or for a removal
before its step 2: so from the terminal a rule of the table comes first, where the page
shows the session's line in its place. A removal of a branch with no worktree asks
nothing. A portal that answers with anything but 200 is not followed either, and the
line is "The portal refused to say which sessions work there: {its line}. A session at
work there is not seen."

**The copy in a clone finds the portal** as `install` does: in the registration of
`.mcp.json` at the top of the folder it runs in, for the portal's address and the
project. Without one it says "No registration of the portal in {folder}: a session at
work there is not seen, and the record will lack this change." and goes on.

**The copy in a clone is the script as it was at its `install`.** `install` run again
brings it up to date. This build's `tools/portal-service.sh update` runs the service's
folder's own copy of `install`, once that folder is up to date, so the page and the
terminal run the same script here. `install` reads the portal's address from the
service's folder's `.mcp.json`, which git tracks, and which names port 4270 and the
project AP in every copy of this repository. So `update` runs it only when that
address is the service's own:

- **It runs it** after an `update` of the real service with systemd that ends with
  "OK", the service stopped included, when the port in `.mcp.json` is the port the
  service's unit answers on. It runs it with the service's folder as its working
  folder, as `python3 {service's folder}/templates/worktree-script.py install`.
- **Otherwise it runs none,** and writes why: "The worktree script
  was not installed: .mcp.json names port {port}, and this service answers on
  {port}." for another port, "The worktree script was not installed: .mcp.json names
  no port of the portal." when it names none or is not there, and nothing for a second
  portal, whose `.mcp.json` names
  the real portal, or with no systemd, where no unit says the port.
- **What `install` writes,** on either of its outputs, `update` writes on its standard
  output before its own last line, which stays last: the operator reads `update`'s
  last line to know whether the portal was restarted, not restarted or is stopped.
  The line of why none was run stands there too. A portal that is stopped gives "Installed. The portal did
  not answer". Whatever `install` ends with, `update` still ends with 0, as the portal
  runs the pushed code all the same; when `install` could not be run at all, as with
  no `python3`, the line is "The worktree script was not installed: {why}".
- **`install` writes the main branch in the config only when it differs** from what is
  there, so that an `update` meets no `make` that writes the config at the same moment:
  git refuses a write while another holds `config.lock`, ending with 255.

**After a run from the terminal that changed something,** the script tells the portal,
with `POST /projects/{project}/worktrees/reports`, and waits 5 seconds at most. When
that fails it says so in one line, and the record lacks the change. `--session N`
names the session that ran it. The lines: "The portal did not answer: the record
lacks this change." and "The portal refused the report: {its line}". The run still
ends with 0.

## The folder a session works in

- **`lead` gains `folder`,** in the MCP tool and in `POST /projects/{project}/lead`:
  text that starts with `/` and has no line break, `\n` or `\r`, and since AP-225 no
  NUL character, not needed. Any other character may stand in it, a space included. Anything else is refused, as a title
  with a line break is: `""`, `src`, `C:/Users/me` and `/a` with a line break and `b`
  do not pass. The folder is kept as it is given, a `/` at its end included: the portal
  does not look at the disk for it.
- **A refused `lead` opens no session** and adds no event, as any refused call.
- **The `/lead` skill's first step runs `git rev-parse --show-toplevel` first,** and
  passes what it prints as `folder` when that is one line that starts with `/`.
  Otherwise it leaves `folder` out, and the session opens with none. Tried on this
  machine: in a worktree it prints the worktree's folder, not the main folder's; in a
  subfolder it prints the top; outside a clone it prints `fatal: not a git
  repository` and ends with 128. The skill's file under `templates/skills/lead/` and
  this build's copy in `.claude/skills/lead/` change alike.
- **`session-started` holds it** as `folder`, beside `agent`, only when it was given. A
  session from before has none.
- **`GET /projects/{project}/sessions` and `.../sessions/{session}` answer it** as
  `folder`, when the session has one. A session in an answer is written whole, so
  `folder` also goes with it, as `claudeCodeSessionId` does: in the answers of the
  Activity page and of the timeline for their live sessions, and in the Project page's
  answer for its live and its recent sessions, all through `liveSessionsOf` in
  `src/api/live-sessions.ts` and `RecentSessions`. No page shows it, and the briefing,
  which holds no session whole, does not name it. The feed and the
  reading of runs read only the event's kind and session, and do not change.
- **The folder is taken once, at the lead.** A session that moves to another folder
  later keeps the one it gave.
- **What it may cost:** the answers read the record as they do now. The session loses a
  little of its cost: a report made before the lead is not the session's, and the git
  command comes before it. So one more model request, the one that reads git's answer,
  and the run of git are not counted, against the one request not counted today.
- **A session works in a worktree** when its `folder` is the worktree's `folder`, each
  with every symbolic link followed where the folder is there. Several sessions can
  work in one.
- **A live session** is one that is neither ended nor found dead. A session found dead
  refuses nothing: a file that is not committed still does. A session closed with no
  handoff is live until it is found dead, 30 minutes after its last sign of life, and
  refuses until then.
- **When a session last worked in a worktree** is the newest sign of life of the
  sessions with that folder, by the record's clock. With no such session the page
  writes "none known".

## The addresses

All under `/api`, as the others.

| Address | What it does |
| --- | --- |
| `POST /projects/{project}/clone` | Makes the clone's main folder known: "Where a clone is" above. |
| `GET /projects/{project}/worktrees` | What the Worktrees page shows. |
| `POST /projects/{project}/worktrees` | Makes a worktree. It takes `name`. |
| `POST /projects/{project}/worktrees/{name}/bring-up-to-date` | Brings one up to date. |
| `POST /projects/{project}/worktrees/{name}/remove` | Removes one. |
| `POST /projects/{project}/worktrees/reports` | Records what the script did from the terminal. |

**`GET /projects/{project}/worktrees`** runs `list`, and answers with:

- **`asOf`,** the record's time of the answer, as every page's answer has it.
- **`command`,** the line that makes the clone known, in every answer.
- **`clone`,** as `list` has it, or `null` when the portal knows no clone, and then no
  `worktrees`.
- **`worktrees`,** each as `list` has it, and with:
  - `sessions`: the live sessions that work in it, by number, each with `number`,
    `name` when it has one, and `item` when it holds a work item: `id`, `kind` and
    `title`;
  - `lastWorked`: a time, or none;
  - `upToDateRefusal` and `removeRefusal`: when a live session works there, the line
    of "A session at work" below, in place of the script's own;
  - `canBeRemoved`: true when `removeRefusal` is none;
  - `startCommand`: `cd {folder} && claude`, for the main folder and for a worktree
    with a name and a branch, when no live session works there and its folder is not
    gone. The folder is quoted as the shell needs it: as it is when it holds only
    letters, digits, `/`, `.`, `_` and `-`, and otherwise between single quotes, with
    each `'` in it written `'\''`, in the manner of Python's `shlex.quote`, which leaves
    a few more characters bare. `command` quotes the
    portal's folder the same way.
- **A clone whose folder is gone** is answered with `clone`, its `folder` and `gone`,
  and no `worktrees`. The portal looks for the folder itself.
- **A `list` that names another main folder** than the one the portal knows is a
  `failure`, with the line "{folder} is no longer the main folder of its clone: run
  install in its main folder."
- **Each of these answers is a 200.** An unknown project is refused with 404, as for
  every page.
- **A `list` that fails for any other reason,** or is not done after 20 seconds, is
  answered with `clone`, its `folder` and `failure`, the script's line, and no
  `worktrees`.
- **What it may cost:** it reads the record once and runs the script once, and the
  script runs git four times for each worktree, and five in a clone with no remote,
  with one `git ls-files` more for each worktree that reaches the row of submodules,
  and one `git for-each-ref` for the clone. On
  this build's clone, with eight worktrees, `list` alone took 0.15 seconds. Matching the
  sessions reads the disk once for each folder that the sessions gave. The answer comes
  within 2 seconds there. The lead measures it before the commit.
- **`command`** is `python3 {templates}/worktree-script.py install`, with the whole
  path of the portal's own `templates/` folder: the portal's copy makes the clone
  known from any clone, before the clone has a copy of its own.
- **A session works in a worktree** as "The folder a session works in" says: its
  `folder` and the worktree's, each with every symbolic link followed where the
  folder is there, are the same; a folder that is not there is compared as it was
  given. `sessions` holds the live ones, the lowest number first. `lastWorked` reads
  every session with that folder, whatever its state, so a worktree made anew under
  an older folder shows when a session last worked in the older one.
- **An unknown project** is refused with 404, before the script runs.

**A session at work.** The line names each live session that works there as the pages
write a session, the lowest number first, with "and" between the last two, as the
pages join a list: `Session 64 "public site page" works
here.`, or `Session 62 "rebased commits design" and session 64 "public site page"
work here.`

**The three calls that change something** take `session` if there is one, and `where`,
which is `page` when the page calls, and is left out otherwise: any other value is
refused with 400. Making takes `name`, one line of 1 to 100 characters, which the
script then judges; the other two take the name in the address. A call that names a
live or a dead session records its sign of life, refused calls included, but for a
body that does not fit, which is refused before the session is read. They refuse in
this order:

1. **A body that does not fit:** 400, as an epic's creation refuses it.
2. **An unknown project:** 404. **An unknown session:** 404. **An ended one:** 409.
3. **No clone known, or its folder gone:** 409, with "The portal does not know where
   this project's clone is." or "The clone was at {folder}, and is not there now.":
   the page's lines without the command.
4. **The portal runs `list` first,** as `GET` does, and refuses as `GET` fails: 409
   with "{folder} is no longer the main folder of its clone: run install in its main
   folder." or with `list`'s failure. So a change never acts on another clone that
   now stands in the known folder.
5. **A live session works in the worktree,** as `list` gives its folder: 409, with the
   line above. A session cannot bring up to date or remove the worktree it works in
   itself. Making is not refused so: there is no worktree yet.
6. **What the script refuses:** 409 with its line, but 404 for "There is no worktree
   {name}.". A fetch that failed is a 409, and so is a held lock. Any other failure
   of the script, git's or one that writes no JSON, is a 409 with "The worktree
   script failed:" and its last line, as for `list`.

- **Each runs the script:** `make` or `bring-up-to-date`, each with `--undo-conflict`,
  or `remove`, each with `--asked`.
- **Making or bringing up to date answers 200** with `worktree`, as `GET` has it,
  `steps`, which is `none`, `ran` or `failed`, `stepsOutput` when they failed, and
  `warning` when the script gave one. Bringing up to date adds `from` and `to`, as the
  script gives them.
- **Removing answers 200** with `removed`: `name`, `branch` and `head`, and `warning`
  when the script gave one.
- **After a 200 the portal adds the event,** from the script's answer, with `where`
  when the call gave it and the session when it named one: `worktree-made` with the
  worktree's `name`, `branch`, `folder` and `head` and `steps`;
  `worktree-brought-up-to-date` with its `name`, `branch`, `from`, `to` and `steps`;
  `worktree-removed` with `removed`. A refusal, a failure and a run stopped at its
  limit add none.
- **The portal stops the script after 15 minutes,** with every program it started: it
  sends SIGTERM to the script's group, and SIGKILL to the group when it has not ended
  5 seconds later. A group has ended when signal 0 to it fails, which the portal tries
  every 100 milliseconds; the end of the script alone is not enough, as git may still
  be deleting what it wrote. The portal answers only once the group has ended. SIGTERM
  lets git delete a worktree it was making and its lock files, where SIGKILL leaves it
  locked "initializing": tried by the reviewer of AP-229 on 2026-12-09 in a scratch
  repository. A run stopped while the worktree was there already, as during its
  steps, adds no event: the page shows the worktree, and the record lacks its making.
  A run under way when the portal stops ends its call with no answer, as the portal
  ends, as "A portal that restarts during a run from the page" above says; the page
  then says "The portal has not answered. Reload to see how it stands.". It answers
  409: "It was not done after 15 minutes, and was stopped." What is left is as
  "What a run that stops part way leaves" says. `list`'s limit of 20 seconds stops it
  the same way, so a `list` takes 25 seconds at most, within the 30 that `install`
  waits.
- **The portal goes on answering every other call meanwhile,** the repository script's
  among them, which git's hook sends while the script runs.

**`POST /projects/{project}/worktrees/reports`** takes `what`, which is `made`,
`brought-up-to-date` or `removed`, and what that event holds, as the table below has
it. It takes `session` if there is one. It adds the event with `where` as `terminal`.
It does not look whether the worktree is there.

- **The fields:** `name` as a name is, `branch` one line of 1 to 250 characters with
  no NUL, `folder` as `clone` takes it, `head`, `from` and `to` each 7 to 40 of the
  characters `0` to `9` and `a` to `f`, and `steps` one of `none`, `ran` and `failed`.
  A field the kind does not hold, `where` among them, or one missing, is refused with
  400. `branch` is the name under the rules of a refusal, and is kept all the same, as
  the event holds it.
- **It refuses** a body that does not fit with 400, an unknown project or session with
  404, and an ended session with 409, in that order, as the three calls that change
  something do. A call that names a live or a dead session records its sign of life.
- **It answers 200** with `report`: `what` and the fields as recorded.
- **What it may cost:** it adds one event, and for a call that names a session reads
  the sessions and adds its sign of life, as every such call does.

**No MCP tool.** An ordinary session needs none of this, and a tool's description
would weigh on each one. An agent uses the addresses.

## What is recorded

| Kind | When | What it holds |
| --- | --- | --- |
| `clone-located` | the clone's main folder becomes known, or changes | `folder` |
| `worktree-made` | a worktree is made | `name`, `branch`, `folder`, `head`, `steps`, and `where` when it has one |
| `worktree-brought-up-to-date` | one is brought up to date | `name`, `branch`, `from` and `to`, the commits it was at before and after, `steps`, and `where` when it has one |
| `worktree-removed` | one is removed | `name`, `branch`, `head`, and `where` when it has one |

- **The one who did it** is a session when the call names one, and otherwise an API
  caller, as for every event. The record knows no human. `where` says that it came
  from the page or from the terminal.
- **A refusal adds no event.** A run whose steps failed adds its event, with `steps`
  as `failed`: the worktree is there.
- **The portal keeps no list of worktrees.** Git has it. The events are their
  history, for the feed.
- **`session-started` gains `folder`,** as above.

**In the feed of the Activity page,** each has a line:

| Event | The line |
| --- | --- |
| `worktree-made` | "made the worktree ui" |
| `worktree-brought-up-to-date` | "brought the worktree ui up to date" |
| Either, with steps that failed | the same, and ", and its steps failed" |
| `worktree-removed` | "removed the worktree ui" |
| `clone-located` | "made the clone known at {folder}" |

Before it stands who did it, as on every line: a session with its name, or "an API
caller". With `where`, "from the Worktrees page" or "at the terminal" comes before
", and its steps failed": "made the worktree ui at the terminal, and its steps
failed", and "brought the worktree ui up to date from the Worktrees page".

Each has the mark "change", grey, as the feed's "anything else" in
[the pages](pages.md) has it, and names no work item.

**Telegram sends none of them.** Its list of what it sends stays as it is.

## The Worktrees page

At `/projects/{project}/worktrees`. The row of links on every page links to it, beside
Activity and Quality, since AP-242; until then the Project page's head did. Its own head
links back to the Project page. The rows of the
Projects page keep their two links.

It shows what `GET /projects/{project}/worktrees` answers, as the sample has it:

- **The head** says when the page was loaded, as the sample has it. The page does not
  update itself. The tab's title is "Worktrees", as the other pages of a project have
  theirs. The panel's head counts every worktree listed but the main folder, those
  gone and those with no name included: "4 beside the main folder", "1 beside the main
  folder", or "none beside the main folder".
- **One line above the table** says where the clone's folders are, which branch behind
  is counted against, and when the clone last fetched, as the sample has it, and ends
  "This page fetches nothing." Its other cases:
  - with `lastFetch` none: "Behind is counted against {branch}. When the clone last
    fetched is not known.";
  - with no main branch named: "No main branch is named, so behind is not counted. Run
    this in the clone:" and `command`;
  - with a main branch named that is not there, so that `behind` is none in every row:
    "The main branch {branch} is not there, so behind is not counted. Run this in the
    clone with --main-branch:" and `command`.
- **A time** is written as the other pages write one, with how long ago, counted to
  `asOf`. A time after `asOf`, as a fetch by the machine's clock can be, reads "0 s
  ago".
- **The Folder column** has the folder's last part when it stands directly in the
  folder the line names, and its whole path otherwise.
- **The Session column** names each live session that works there, as the pages write
  a session and linked to its page, the lowest number first. Under each, the work item
  it holds, its id linked, its kind as a mark and its title, or "holds nothing". With
  none, "no live session".
- **The figures:** Behind as a number. Not pushed as "1 commit" or "{n} commits", and
  a 0 as "0". Not committed as "1 file" or "{n} files", and a 0 as "nothing". A figure
  above 0 is amber, and a 0 is grey. A figure of a thousand or more has its thousands
  separated, as the pages write one. The Branch column has "none, at {head}" for a
  worktree with no branch. A gone worktree has "its folder is gone" in place of all
  three figures.
- **A kind of work item** has the mark the pages give it, not the colour the sample
  drew.
- **One row for each worktree,** with the columns of the sample.
- **Three marks:** "main folder", "can be removed" when `canBeRemoved` is true and
  `changing` is false, and "no branch". "can be removed" stands only where the button
  works.
- **The two buttons** stand in the row of a worktree with a name and a branch. A
  button whose refusal is not none is greyed, with the line under it. Built with
  AP-229. Every button and box is marked `autocomplete="off"`, so that a browser that
  keeps a control's state across a reload, as Firefox does, shows the page as it was
  loaded.
- **A row with no buttons** shows its refusal's line in their place, but for the main
  folder, which shows nothing there. When its two refusals differ, it shows each that
  is not none, bringing up to date first; when they are the same, the line once.
- **A row with a `startCommand`** shows it.
- **The panel "A new worktree"** has a box for the name and the button "Make it".
- **While `changing` is true,** every button is greyed, and one line says "A worktree
  of this clone is being changed. Reload to see when it is done." The line stands
  from AP-226 on, before the buttons come.

**What a click does:**

- **"Make it" and "Bring up to date"** call their address at once. The row, or the
  panel, says "Working, this can take a minute" until the answer comes, and every
  button of the page is greyed meanwhile. The page waits 16 minutes at most, then
  says "The portal has not answered. Reload to see how it stands."
- **"Remove" asks first,** in a box that opens over the page: the folder, as the
  sample names it, the branch,
  and the `ignored` entries of the worktree, which go with the folder. With more than
  10 it says how many more. "Remove it" calls the address, and "Keep it" closes the
  box. After "Remove it", the row says "Working, this can take a minute" and every
  button is greyed, as for the other two.
- **A call that ends with no answer,** at the page's 16 minutes or sooner, when the
  browser gives up on it, as Firefox does after 300 seconds, gets "The portal has not
  answered. Reload to see how it stands.". The run goes on in the portal, and is
  recorded when it ends.
- **After a 200** the page loads again, and says once what was done, above the table,
  with the start command after a making, the `warning` when there is one, and the
  steps' last lines when they failed: "Made the worktree {name}. Start a session there
  with:" and `startCommand`, "Brought the worktree {name} up to date, from {from} to
  {to}.", or "The worktree {name} was up to date already, at {to}." when the two are
  the same, or "Removed the worktree {name} and its branch {branch}."; then "Its steps
  failed:" and `stepsOutput` as it is written, line by line. A branch with no worktree,
  removed through a race, reads as a worktree removed.
- **After a refusal** the page loads again, and shows the refusal's line once under
  the button that was clicked, or under the panel "A new worktree" for "Make it", or
  above the table when that row is no longer there. When the button is greyed after
  the reload with the same line under it, the line is not shown twice.
- **Once** means the page keeps the line in the tab's own storage, `sessionStorage`,
  across the one reload, shows it, and forgets it: a reload after that shows no line.

**Words that must be exact:**

| Where | The words |
| --- | --- |
| No clone known | "The portal does not know where this project's clone is. Run this in the clone:" and `command` |
| A clone whose folder is gone | "The clone was at {folder}, and is not there now. Run this in the clone where it is now:" and `command` |
| A `failure` | "The worktrees of the clone at {folder} could not be read:" and the line |
| No live session | "no live session" |
| `lastWorked` is none | "none known" |
| `lastFetch`, `behind` or `notPushed` is none | "no data" |
| A worktree whose folder is gone | "its folder is gone" in place of the figures |

## What the human's word did not name

The scope's "Added to that choice" holds here too. This design adds:

- **`where`, and the report from the terminal:** the scope records each worktree made,
  brought up to date or removed. A run from the terminal is one too.
- **The file `.agents-portal/worktree-steps.sh`:** the scope says a project names its
  steps, and not where.
- **The main branch is named once, at `install`:** the scope says each project has
  one, and not how the portal knows which.
- **A locked worktree is refused,** and a worktree with no name is listed and not
  changed: the script changes only what it could have made.
- **The mark "can be removed" stands only where the button works.** By the scope it
  would also stand on a locked worktree, or one with no name, that holds no work. A
  mark beside no button would send the human looking for one.
- **In a clone with no branch of a remote, a removal is refused for the commits that
  the main branch lacks:** by the scope's words every commit there is not pushed, and no
  worktree could ever be removed.
- **One change at a time for a clone:** two runs of git in one clone at once can meet.
- **A worktree with submodules is not removed by the script:** git refuses it, and the
  script never removes with `--force`.
- **A making that was cut short and left a worktree is not made anew by the script:**
  the worktree may hold work by then.
- **The script no longer refuses the name `service`.** That name is this build's own.
  `tools/portal-service.sh install` refuses a service's folder that is on a branch
  in its place, and so does `update`, after its fetch and before the service's folder
  or the service changes: "{folder} is on the
  branch {branch}, so a session may build there; the service's folder has no branch,
  and it is left as it is: move it away, then run bash tools/portal-service.sh
  install". A folder in the middle of a rebase has no branch, and is not refused. The script leaves the service's folder alone by its own
  rules: it has no branch, so bringing it up to date and removing it are refused, and
  making `service` meets "{folder} is there already."

## The docs that change when it is built

- **[Records](records.md):** the four kinds, and `folder` on `session-started`.
- **[API and MCP](api-and-mcp.md):** the addresses, and `folder` on `lead`.
- **[The pages](pages.md):** `clone-located` and the three worktree events in the
  feed's list and in its row "Anything else" of the marks. One more page, and its
  buttons among the exceptions to
  "Pages only show".
- **[The setup guide](../setup/setup-guide.md) and [its design](setup-guide.md):** one
  more step, which runs the script's `install`.
- **[The build guidelines](../build/guidelines.md), "Several sessions at once", and
  [running the portal](../running/running.md):** the script's commands in place of
  `tools/worktree.sh`, which is removed.
- **[The public site](public-site.md):** its sample says that the portal sends nothing
  outside the machine unless Telegram is connected. With this built, a fetch does too,
  when a worktree is made or brought up to date.

## The order it is built in

Each entry becomes a work item of epic 14, "Worktrees: a folder for each session",
once this design is agreed.

1. **A session says which folder it works in.** `folder` on `lead`, on the event and
   in the answers, and the skill's step.
2. **The script lists, and the portal knows the clone.** `list` and `install`, the
   main branch, the address `clone`, and `clone-located`.
3. **The Worktrees page shows a project's worktrees.** The address, the page with no
   button, and the link on the Project page.
4. **The script makes, brings up to date and removes from the terminal.** The three
   commands, the lock, the project's own steps, the reports, the three events and
   their lines in the feed.
5. **The setup guide hands the script out, and this build uses it.** The guide's
   step, this build's steps file, the guidelines, `tools/worktree.sh` removed, and
   the refusal in `tools/portal-service.sh`.
6. **The page and the API make a worktree, bring one up to date and remove one.** The
   three addresses, the buttons and the box that Remove opens.
7. **The whole of it is checked** on a second portal, with real sessions in real
   worktrees.
