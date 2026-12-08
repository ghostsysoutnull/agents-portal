# Design: commits and pushes

Status: agreed on 2026-12-05. The six questions the human answered are at the end. A
reviewer checked it on the same day, before any code, and its 12 faults are corrected
here. The rules of the pages were written on 2026-12-06, with AP-58: "The
pages (AP-58)".

Part 9 of the design. It says how the portal learns of the commits and the pushes of a
project's repository, what it keeps of them and where they are shown, for "Link to code"
in the [scope](../scope/scope.md). It builds on [the records](records.md),
[capture](capture.md), [the API and MCP surface](api-and-mcp.md) and
[the pages](pages.md), and adds to each of them.

## Why

Until 2026-12-05 the portal recorded nothing about commits. On that day 13 commits sat on
the machine, not pushed, and no page said so. A work item's page could not show the
commits that built it either, though each commit's message starts with the work item's id.

## Who tells the portal

- **Git tells it.** One git hook in the clone runs one small script, the repository
  script, whenever a branch of the clone or a branch of a remote moves: at a commit, a
  merge, an amend, a rebase, a pull, a push, and when a branch is deleted.
- **The hook is `reference-transaction`.** It is the only hook of git that runs in all of
  these cases. Git has no hook that runs after a push or after a branch is deleted. It
  needs git 2.28 or newer.
- **The script notes where every branch stands at that moment,** before git's command
  returns. That takes a moment. A commit followed at once by a push is so noted twice:
  first not pushed, then pushed.
- **Sending is apart from git's command.** The script sends each state it noted to the
  portal, in the order it noted them: the commits the portal lacks, and where every
  branch stood. The portal never reads a repository.
- **The agent does nothing.** There is no tool for it and no step in a skill. A commit
  made by the human in a terminal is recorded the same way.
- **The same script brings in the commits from before.** It is run once when the clone is
  set up, and sends every commit that a branch has, in one state.
- **The script takes the portal's address and the project from the repository's MCP
  registration,** when it is installed, so one place names them.
- **One command of git is one state.** Git runs the hook once for each branch that a
  command moves, and the script sends only the last state that the command left. Added
  on 2026-12-05, with AP-65.

This narrows a rule of [capture](capture.md). "No hooks" was decided for hooks that watch
a Claude Code session, and it still holds for those. This git hook is the one exception.

## What is kept

**Of a commit**

| What | Which |
| --- | --- |
| Its id | The full id that git gives it. A page shows the short id: its first seven characters. |
| Its parents | The ids of the commits it follows. They are how the portal tells which branch has which commit. No page shows them. |
| Its message | The first line only. |
| Its author | The author's name. Not the email address. |
| Its time | When the commit was made, as git says: the committer's time, in whole seconds. |
| Its branch | The branch it was first seen on. |
| The ids it names | The ids of work items found in its whole message. |

Nothing of the code is kept: no file names, and no lines added or removed.

**Of a remote,** since AP-94, a commit's id leads to the commit on GitHub: its name and
its web address, when its address is on GitHub. Nothing else of its address is kept.

**Of a branch:** its name, the remote it belongs to when it is a remote's branch, and the
commit at its tip. A remote's branch is written with its remote before it, as git does:
"origin/main". A branch of the clone is written by its name alone: "main". A pointer to a
branch, such as "origin/HEAD", is not a branch.

**A branch has a commit** when the commit is at its tip, or is reached from its tip by
going from commit to parent.

## The states of a commit

A commit is in one of three states. Each is worked out from where the branches stand now.

| State | When |
| --- | --- |
| Pushed | A remote's branch has it. |
| Not pushed | A branch of the clone has it, and no remote's branch has it. |
| No longer on a branch | No branch has it, of the clone or of a remote. |

- **A commit is never removed from the record.** One that was amended or rebased away
  stays, and reads "no longer on a branch". So does a commit whose branch was deleted
  before it was merged: the portal cannot tell the two apart.
- **A commit that is no longer on a branch does not count as not pushed.**
- **Pushed does not ask which remote's branch.** A commit made on a branch that has no
  remote branch of its own is pushed once it is merged into a branch that is pushed.
- **A commit can go back to "not pushed".** A branch is pushed, GitHub merges it as one
  new commit and removes the remote's branch, and the clone keeps its own branch: that
  branch's commits read "not pushed" again until the clone's branch is deleted.
- **A commit that a branch has again** reads by the table again.

## What counts as a push

A push is recorded when a state makes commits pushed that the portal held as not pushed.
It says which commits, and which remote's branches moved to have them.

- **Commits that arrive from a remote,** by a pull, were never held as not pushed. They
  are recorded as commits that arrived pushed. No push is recorded for them.
- **A push that failed** moves no branch of a remote, so nothing is recorded.
- **A push made while the portal was not running** is recorded when the portal next takes
  a state, and is shown at that time, not at the time of the push.
- **A commit made and pushed while the portal was not running** arrives pushed. No push
  is recorded for it.
- **A commit is in one push at most.** One that was pushed, lost its remote's branch and
  is pushed again gets no second push. A pull looks the same: a branch is pushed, GitHub
  merges it and removes the remote's branch, and the pull brings the merge. The portal
  cannot tell that from a push, so it records neither. Added on 2026-12-05, with AP-64.

A push has an event of its own, though it follows from the branches, because the log does
not otherwise say where one state ends and the next begins.

## A commit's work items and its session

- **A commit names an id** when its message has it: the project's key, a hyphen and a
  number that does not start with 0, with no letter, digit or hyphen directly before it
  and no letter or digit directly after it. The key is matched as it is written, in
  capitals, and a letter is one of A to Z or a to z. The whole message is read, not only its first
  line. An id is taken once, in the order the ids appear.
- **Whether an id is a work item is looked at when a page or an answer is made.** An id
  that is no work item of the project is left out.
- **A commit is marked when none of the ids it names is a work item of the project,**
  and when it names none. The mark reads "names no work item".
- **A commit's session is worked out from the record.** It is the session that held, at
  the commit's time, a work item the commit names. A claim's beginning and its end are
  cut to whole seconds first. The claim then covers the commit's time from the second it
  began up to, and not at, the second it ended. When the commit names several work
  items, they are tried in their order and the first one with such a claim gives the
  session.
- **A commit with no session shows its author's name** where another shows its session.

## How they are recorded

New kinds of event:

| Kind | Added when | Details |
| --- | --- | --- |
| `commit-recorded` | the portal learns of a commit it does not have | the commit's id, its parents, the first line of its message, its author's name, its time, its branch, the ids its message names, and `arrivedPushed` when a remote's branch has it in the state that brings it |
| `branch-moved` | a branch stands at another commit than the portal has for it, is new, or is gone | the branch's name; the remote's name when it is a remote's branch; the commit at its tip, absent when the branch is gone |
| `push-recorded` | a state makes commits pushed that the portal held as not pushed | the ids of those commits, in the order they were recorded, and the remote's branches that moved in that state and have at least one of them, in the order the branches are answered: by their remotes, then by their names |
| `remote-recorded` | a state brings a remote on GitHub that the portal does not have or has with another web address, or lacks one the portal has; added on 2026-12-06, with AP-94 | the remote's name, and its web address when it has one |

- **One state adds all its events together:** all of them, or none. They are added in
  this order: each `commit-recorded`, a parent before its children; then each
  `branch-moved`, in the order of the state's list, and those of branches that are gone
  after them, by name; then the `push-recorded`.
- **A commit the portal has is not recorded again.** A state that changes nothing adds no
  event.
- **Since AP-94, a commit's id leads to the commit on GitHub,** each `remote-recorded`
  comes after the `push-recorded`, and the kinds are four.
- **Who did it** is a caller of the API, for all three kinds. The commit's author and its
  session are not the event's "who".
- **When it happened** is when the portal learned of it. The commit's own time is in the
  details.
- **A `commit-recorded` is no part of a work item's history,** though it names work
  items. The work item's page has its commits in a section of their own.
- **The states of a commit and the count of commits not pushed are not recorded.** They
  are worked out from the commits and from where the branches stand.

**A commit's branch,** in `commit-recorded`, is the first branch in the state's list
that has the commit. The script lists the branch that is checked out first, then the
clone's other branches by name, then the remotes' branches by name. So a commit just made
gets the branch it was made on, and the commits brought in at setup get the branch that
was checked out then, where it has them.

**Where commits are listed in an order,** it is by their time, and where two have one
time, by the order they were recorded. A rebase gives a whole series one time, and this
keeps the series in its order. The one exception is the list of commits in a
`push-recorded`: it is in the order they were recorded, with no look at their time.

## The addresses

No tool is added: an agent has nothing to do with commits on the portal.

| Address | What it does |
| --- | --- |
| `POST /projects/{project}/repository` | Takes a state of the repository from the script, and records what is new in it. |
| `GET /projects/{project}/repository` | Where the portal has each branch, and the commits that are not pushed. The script reads it to know which commits the portal lacks. Since AP-94, also the remotes the portal has. |
| `GET /projects/{project}/commits` | Every commit of the project, newest first: what is kept of it, its state, its work items and its session. |

**What a state holds**

- **`commits`:** each with its id, its parents, its whole message, its author's name and
  its time. A parent comes before its children.
- **`remotes`,** since AP-94, a commit's id leads to the commit on GitHub: each remote of
  the clone whose address is on GitHub, with its name and its web address. The list is
  whole each time, as that of the branches is.
- **`branches`:** every branch of the clone and every branch of a remote that the clone
  knows, in the order given under "How they are recorded", each with its name, its
  remote when it has one, and the commit at its tip. The list is whole each time: a
  branch the portal has and the list lacks is gone.

**What the portal refuses**

- **A state that names a commit the portal lacks and the state does not bring,** as a
  parent or as a branch's tip. A parent that the state brings after the commit that
  names it counts as not brought. The refusal says which commit. The script then sends
  every commit that a branch has, once, and the portal keeps the ones it lacks. Refused
  again, the script gives up until it next runs.
- **Nothing is recorded from a refused state.**

**What the other answers gain**

- **A project** gains the count of commits not pushed, and the count for each branch of
  the clone that has any. A project of which the portal has no commit says so in their
  place.
- **A work item** gains its commits: those that name it, oldest first.
- **The feed** gains its lines for commits and for pushes.

A state is not a sign of life of any session, and takes no session.

## Where they are shown

**The Activity page,** in the feed. A line stands at the time the portal learned of the
commit or the push. The feed's column "Session" is headed "Who" from now on, since it
holds an author's name too. Under it a session reads "session 14", not "14" as
under "Session". Since AP-58.

- **A commit:** its who is its session, or its author's name when it has none. Its
  sentence is "committed 7aa737f on main:", then the first line of the message. An id
  inside that line is text, and is not linked. Since AP-93, the feed's lines name their
  work item, an id of a work item in that line is a link: [the pages](pages.md), "Each
  line of the feed says what it is about". A marked commit has "(names no work
  item)" after it. "The pages (AP-58)" below has the sentence of a commit with no
  branch and of one with an empty message.
- **The commits that one state brings and that arrived pushed** are one line, not one
  for each: "61 commits arrived that were already pushed", or "1 commit arrived that was
  already pushed". Its who is left empty. So the commits brought in at setup, and the
  commits of a pull, do not fill the feed.
- **A push:** its who is left empty, since git does not say who pushed. Its sentence is
  "3 commits were pushed to origin/main", or "1 commit was pushed to origin/main". With
  several branches: "to origin/main and origin/next".
- **An empty who is shown empty,** not as "an API caller".
- **A branch that moved** has no line of its own.

**The Project page,** in the head, on a line after the counts of work items:

| What is so | The line |
| --- | --- |
| The portal has no commit of the project | "Commits: no data." |
| No commit is not pushed | "No commit waits to be pushed." |
| Commits are not pushed, all on one branch | "3 commits not pushed, on main." |
| Commits are not pushed, on several branches | "5 commits not pushed: 3 on main, 4 on next." |

A commit that two branches of the clone have is counted once in the sum and once under
each branch, so the parts can add up to more than the sum. The branches are in the order
of their names.

**The Item page,** in a section "Commits", after Defects caused and before History. One
row for each commit that names the work item, oldest first: its time, its short id, its
branch, the first line of its message, its session or its author's name, and its state.
The state reads "pushed", "not pushed" or "no longer on a branch". When a commit was
pushed is not shown. With no commit the section reads "No commits."

**The Session page** shows the session's commits when it is built, with AP-22, the
Session page.

## When something goes wrong

- **The portal is not running.** The commit or the push goes through, never refused, and
  slowed only by the moment the script takes to note where the branches stand. The
  sending gives up without a word. The next time the script runs, it sends everything
  the portal lacks. Since AP-90 the sending first tries again, three more times in 22
  seconds, so a restart of the portal loses nothing: "Trying again" in "The repository
  script and its hook".
- **The script fails for any other reason.** Git's command is not touched by it either.
- **Two states close together,** such as a commit followed at once by a push. Each is
  noted when it happens and they are sent one after the other, so an older state never
  arrives after a newer one.
- **The hook is gone,** or a clone was never set up. The portal cannot tell this from a
  repository with no new commits. The pages show what the last state said.

## What this changes in the other parts

Each is written into its own doc with the work item that builds it:

- **Records:** since AP-94 a fourth kind, `remote-recorded`, and the remote. Before it,
  the three kinds of event, and the commit and the branch in "What the
  events describe". "An item's history is the events that name it" gains its exception:
  a `commit-recorded` names work items and is no part of their history.
- **Capture:** "No hooks" is narrowed, and the script joins the pieces.
- **The API and MCP surface:** the three addresses, what a project and a work item gain
  in answers, the feed's new lines, and setting up a repository: the agent puts the
  script and the hook into the clone and runs the script once. The list of what is
  refused with 409 gains the missing commit. The rules "every call that names a session
  records a sign of life first" and "a call that names an ended session is refused" gain
  their exception: a state's body may hold a `session`, which is not read.
- **The pages:** the Activity page's feed and its column "Who", the Project page's head
  and the Item page's section. "Who did something is 'session 6', or 'an API caller'"
  gains an author's name and an empty who.

## The rules in full

Each part is written by the lead before its work item is built, and checked by a
reviewer before any code.

### Commits and branches in the record (AP-63)

**What a state is, in the body of `POST /projects/{project}/repository`**

- **`commits`** is needed: a list, which may be empty. Each entry has:
  - `id`, needed: text of 40 characters, each a digit or a letter from `a` to `f`;
  - `parents`, needed: a list of such ids, which may be empty;
  - `message`, needed: any text, the empty one included;
  - `author`, needed: any text of at least one character;
  - `at`, needed: a time written as ISO 8601 text with `Z` or an offset, such as
    `2026-12-05T14:03:22Z`. It is kept as the same instant, written with `Z`, with a
    fraction of a second cut off.
- **`branches`** is needed: a list, which may be empty. Each entry has:
  - `name`, needed: text of at least one character;
  - `remote`: text of at least one character, or left out for a branch of the clone;
  - `tip`, needed: an id as above.
- **A body does not fit** when a needed field is missing or of another type, when an id
  is not written so, when one id is twice in `commits`, or when two entries of
  `branches` have the same `name` and the same `remote`. It is refused with 400, as any
  body that does not fit, and before a missing commit is looked for.
- **Whatever else the body holds is not read,** a `session` included. A state is no sign
  of life of any session.
- **An unknown project** is refused with 404, after a body that does not fit, as in
  every write.

**A commit that is missing**

- **Every commit a state names must be held or brought.** A parent of an entry of
  `commits` must be a commit the portal has, or an entry that comes earlier in
  `commits`. A branch's `tip` must be a commit the portal has, or an entry of `commits`.
- **Otherwise the state is refused with 409,** and the line "The portal lacks commit
  {id}: send every commit that a branch has." The id is the first that is missing:
  `commits` is gone through in its order and each entry's `parents` in theirs, then
  `branches` in its order.
- **An entry of `commits` that the portal has** is skipped, and its parents are not
  looked at.
- **Nothing is recorded from a refused state.**

**What a state records**

- **`commit-recorded`,** for each entry of `commits` that the portal lacks, in the order
  of `commits`. Its details:
  - `commit`, the id; `parents`; `author`; `at`;
  - `message`, the first line of the message: the text before its first line break,
    `\n` or `\r\n`, and the whole text when it has none;
  - `names`, the ids its whole message names, as "A commit's work items and its session"
    says, each once, in the order they appear: a list, which may be empty;
  - `branch`, the first entry of `branches` that has the commit once the state is
    taken, as `name` and, for a remote's branch, `remote`. It is left out when no entry
    has it;
  - `arrivedPushed`, which is `true` when an entry of `branches` with a `remote` has the
    commit once the state is taken, and is left out otherwise.
- **`branch-moved`,** after them, for each entry of `branches` that the portal does not
  have or has at another tip, in the order of `branches`: `name`, `remote` when the
  entry has one, and `tip`.
- **`branch-moved` with no `tip`,** after those, for each branch the portal has and
  `branches` lacks: the clone's branches first, in the order of their names, then the
  remotes' branches in the order of their remotes and then of their names. Names are
  compared as plain text, so "Z" comes before "a".
- **A branch is one by its `name` and its `remote` together.** "main" of the clone and
  "main" of "origin" are two branches.
- **A branch that is gone and comes back** is new again: it gets a `branch-moved` with
  its `tip`.
- **All the events of one state are added together,** or none. A state that brings no
  commit the portal lacks and moves no branch adds no event. Since AP-94, a commit's id
  leads to the commit on GitHub, such a state adds a `remote-recorded` when it changes
  a remote.
- **The actor** of each event is a caller of the API.

**What is worked out**

- **A branch has a commit** as "What is kept" says, over the commits the portal has.
- **A commit's state** is `pushed`, `not-pushed` or `on-no-branch`, by the table of "The
  states of a commit", from where the branches stand now.
- **The order of commits** is by `at`, and where two have one `at`, by the order they
  were recorded. "Newest first" turns both around.

**What the addresses answer**

- **`GET /projects/{project}/repository`** answers 200 with:
  - `branches`: each branch the portal has, with `name`, `remote` when it has one, and
    `tip`. The clone's branches come first, in the order of their names, then the
    remotes' in the order of their remotes and then of their names;
  - `notPushed`: the ids of the commits that are not pushed, oldest first.
- **`POST /projects/{project}/repository`** answers 200 with the same, as it is after
  the state is taken.
- **`GET /projects/{project}/commits`** answers 200 with `commits`, newest first. Each
  has `id`, `message`, `author`, `at`, `branch` when it has one, as `name` and `remote`
  as in the event, and `state`. AP-64 adds its work items and its session.
- **A project with no commit** answers with empty lists.

**In the code**

- **The record gains `commits`,** with `takeState`, `getAll` and `getRepository`. A
  state with a commit missing throws `CommitMissingError`, which carries the id.
  `getAll` gives each commit's `names` too, which the address leaves to AP-64.
- **Its tests are in `test/record/commits.test.ts`,** written by the lead before the
  code.

### A push, a commit's work items and its session (AP-64)

Written on 2026-12-05, before the code. It adds to the rules of AP-63 above, and changes
none of them.

**A push, in what a state records**

- **A state pushes a commit** when all of these hold:
  - the portal had the commit before the state;
  - its state was `not-pushed`, by where the portal had the branches before the state;
  - a remote's branch has it once the state is taken;
  - it was never pushed before: its `commit-recorded` has no `arrivedPushed`, and no
    earlier `push-recorded` has it.
- **`push-recorded`** is added when the state pushes at least one commit: one event for
  the state, after all its `branch-moved`. Its details:
  - `commits`, the ids of the commits the state pushes, in the order their
    `commit-recorded` stand in the log, with no look at their time;
  - `branches`, each entry of the state's `branches` that has a `remote` and has at
    least one of those commits once the state is taken. Each is `name` and `remote`, in
    the order the branches are answered: by their remotes, then by their names,
    compared as plain text.
- **Such a branch always moved in this state,** so the list is never empty: with its
  tip where it was, the commit would have been `pushed` before. This follows from the
  rules, and has no test of its own.
- **No `push-recorded` is added** for a state that pushes no commit. These are not
  pushes:
  - a commit the state itself brings, whether a remote's branch has it or not;
  - a commit that was `pushed` before the state;
  - a commit that was `on-no-branch` before the state, though a remote's branch has it
    after;
  - a commit that was pushed once, went back to `not-pushed` when its remote's branch
    was removed, and that a remote's branch has again.
- **The actor** is a caller of the API. The event is added together with the state's
  other events, or none is.
- **`POST /projects/{project}/repository` answers as before.** A refused state records
  no push, and the same state sent again, once it fits, records it.

**A commit's work items**

Worked out each time an answer is made, from the work items the project has then.

- **`workItems`** of a commit: each id of its `names` that is a work item of the
  project, in the order of `names`. Each is the work item's `id`, `kind` and `title`, as
  they are now. A list, which may be empty.
- **`namesNoWorkItem`** is `true` when `workItems` is empty, and is left out otherwise.

**A commit's session**

Worked out each time an answer is made, from the claims the record has then.

- **The claims of a work item** are those that `GET /projects/{project}/items/{item}`
  answers under `claims`: each with its session, when it began, and when it ended,
  unless it is still held.
- **A claim covers a commit** when the claim's beginning, cut to the whole second, is at
  or before the commit's `at`, and the claim is still held or its end, cut to the whole
  second, is after the commit's `at`. So a claim that began and ended within one second
  covers no commit.
- **`session`** of a commit is the session of the first claim that covers it: the
  commit's `workItems` are tried in their order, and each one's claims oldest first. It
  is the session's number. It is left out when no claim covers the commit.
- **A commit's session can change from one answer to the next.** A claim still held
  covers a commit made after its session's last sign of life. When that session is then
  found dead, the claim ends at that last sign of life, and the commit has no session
  any more.

**What the addresses answer**

- **`GET /projects/{project}/commits`:** each commit gains `workItems`,
  `namesNoWorkItem` when it is so, and `session` when it has one. `names` is still not
  answered.
- **`GET /projects/{project}/items/{item}`** gains `commits`: the commits whose `names`
  hold the work item's id, oldest first, each as `GET .../commits` answers it. A list,
  which is empty for a work item no commit names. The other addresses that answer a
  work item do not gain it, and neither does the text of the `look_up` tool.
- **`GET /projects/{project}`** gains `commitsNotPushed`, with:
  - `count`, how many commits of the project are `not-pushed`, each counted once;
  - `branches`, each branch of the clone that has at least one of them, with `name` and
    `count`, the `not-pushed` commits that branch has. They are in the order of their
    names, compared as plain text.

  It is left out while the portal has no commit of the project. With commits and none
  of them `not-pushed` it is `count` 0 and an empty `branches`. `GET /projects` does not
  gain it.

**The feed**

`feed` of `GET /projects/{project}/activity` gains three kinds of entry. A
`branch-moved` has none.

| `what` | When | Also has |
| --- | --- | --- |
| `commit-recorded` | a `commit-recorded` without `arrivedPushed`; `at` is the event's time | `commit`, the full id; `message`; `author`; `branch` when the event has one, as `name` and `remote`; `session` when the commit has one, as above; `namesNoWorkItem` when it is so; since AP-94, `web` when the commit has one now |
| `commits-arrived-pushed` | the `commit-recorded` events with `arrivedPushed` that one state brought | `count`, how many they are |
| `push-recorded` | a `push-recorded`; `at` is the event's time | `count`, how many commits it has, and `branches`, as in the event |

- **Which commits one state brought** is read from the log: `commit-recorded` events
  with `arrivedPushed` are of one state when no `branch-moved` of the project stands
  between them in the log. A state that brings such a commit always moves the remote's
  branch that has it, after its commits.
- **A `commits-arrived-pushed` stands where the first of its events stands:** it has
  that event's time, and that event's place among entries of one time.
- **None of the three has `item`, `itemTitle` or `cause`.** A `commit-recorded` entry's
  `session` is the commit's session, not who told the portal. The other two have no
  `session`.
- **The 50 entries are counted with them,** a `commits-arrived-pushed` as one.
- **The Activity page left the three out** until AP-58, commits and pushes on the
  pages, built their lines. Since AP-58 it shows them: "The pages (AP-58)" below.

**In the code and the docs**

- **The event `push-recorded`** joins the kinds of event.
- **The tests stand where the rule is:** those of the record in `test/record/`, those of
  what the addresses answer in `test/api/`, the text of `look_up` in `test/mcp/`, and
  what the Activity page leaves out in `test/pages/`. Since AP-58 the page leaves
  nothing out, and that test is gone. Each can fail: for every rule
  above, a test that fails when the rule is taken out.
- **The docs that change with it:**
  - [the records](records.md): `push-recorded` among the kinds of event, and in the
    order of a state's events;
  - [the API and MCP surface](api-and-mcp.md): `commits` in what a work item answers,
    `commitsNotPushed` in "A project in answers", the three kinds of entry and their
    keys in the feed, and `workItems`, `namesNoWorkItem` and `session` on a commit in
    "The repository and its commits".
  - [the pages](pages.md): the feed of the Activity page can show fewer than 50 lines
    until AP-58. Since AP-58 it shows each entry.

**Cases the tests have**

Beside one test for each rule:

- **Two work items named, held by two sessions:** the first in `names` gives the
  session.
- **The commit's own second:** a claim that ends in it does not cover the commit, and
  one that begins in it does.
- **Another project:** `XY-5` named in a commit of XY, while `AP-5` has claims in AP;
  and `AP-5` written in a commit of XY is no name.
- **A refused state that would have pushed** records nothing, and the push is recorded
  when the state is sent again and fits.
- **One state pushes a commit and brings its child, which arrived pushed:** one
  `push-recorded` with the first, and one `commits-arrived-pushed` with `count` 1.
- **Pushed, back to `not-pushed`, pushed again:** no second `push-recorded`. The same
  for a commit that arrived pushed.
- **One commit that two branches of the clone have:** `count` 1, and 1 under each
  branch.
- **Every commit `on-no-branch`:** `count` 0 and an empty `branches`.
- **The feed:** two states in a row that each bring commits that arrived pushed give
  two entries; one state that brings both kinds gives one `commit-recorded` entry and
  one `commits-arrived-pushed`; and a `commits-arrived-pushed` counts as one of the 50.
- **A session found dead:** a commit made after its last sign of life has the session
  while the claim is held, and none once the session is found dead.

### The repository script and its hook (AP-65)

Written on 2026-12-05, before the code. A reviewer checked it against git 2.53 on the
same day, and its 13 faults are corrected here. It settles the three points of "Decided
when building" below, and changes nothing in what the portal takes or answers.

**What it is made of**

- **The script is one file,** `templates/repository-script.py`, in Python 3 with nothing
  beyond what Python brings, and git. The portal is in TypeScript, but the script runs
  in other repositories, where the portal's Node cannot be counted on.
- **It has four commands:** `install`, `note`, `send` and `uninstall`. A human or an
  agent runs the first and the last. The hook runs `note`, and `note` starts `send`.
- **Its two folders** are both in the clone's common git folder, as
  `git rev-parse --git-common-dir` gives it, so a clone and all its worktrees share
  them:
  - the hooks folder, `hooks`;
  - the states folder, `agents-portal-states`.
- **Git gives some of its folders relative to where it runs.** The script makes each a
  whole path before it uses it.

**`install`**

- **It refuses, with one line and exit 1, and changes nothing,** when, tried in this
  order:
  1. the folder is not inside a working tree of a git clone;
  2. git is older than 2.28;
  3. the clone holds only part of its history, which git calls shallow;
  4. the clone keeps its hooks elsewhere: `core.hooksPath` is set;
  5. the registration is not there, or does not fit: the file `.mcp.json` at the top of
     the working tree, as `git rev-parse --show-toplevel` gives it, and in it the `url`
     of the server `agents-portal` under `mcpServers`, which must end in
     `/mcp/{project}`;
  6. the hooks folder has a `reference-transaction` that this script did not write. The
     one it writes has the line `# agents-portal repository hook` as its second line.
- **Otherwise it:**
  1. copies itself into the hooks folder as `agents-portal-repository.py`;
  2. writes the hook `reference-transaction` there, able to be run;
  3. makes the states folder, and writes the file `registration.json` into it, with
     `project` and `api`: the registration's `url` with `/api` in place of
     `/mcp/{project}`;
  4. notes the state as `note` does, with no command to wait for, and sends as `send`
     does, waiting for it to end.
- **It then says one of three lines and exits 0:**
  - "OK: the portal has {n} commits of this repository.", with the count of
    `GET .../commits`, when the state was answered 200;
  - "Installed. The portal did not answer: the commits are sent when a branch next
    moves.";
  - "Installed. The portal refused the commits: {what `last-error` holds}", for any
    other answer.
- **Run again, it writes the script, the hook and the registration anew,** and sends as
  before. This is how a repository is moved to another project or another address. Run
  from the copy in the hooks folder, it leaves that copy as it is.
- **When the portal did not answer the sending,** `install` asks it nothing more.

**`uninstall`** removes the hook, when it is the script's own, the copy of the script
and the states folder, says "OK: the hook is removed.", and exits 0. With a hook that is
not its own it refuses as `install` does. With nothing installed it says the same line.

**The hook**

- **It is a shell script.** Git runs it with a word, and with one line on its input for
  each pointer that one change of git moves: the old id, the new id and the name. One
  command of git can make several such changes: a push of two branches makes two.
- **It starts `note` only when** the word is `committed` and at least one name starts
  with `refs/heads/` or `refs/remotes/`. So a step of a rebase, which moves `HEAD`
  alone, starts nothing.
- **It hands `note` the id of the process that ran it,** which is git's command.
- **It always exits 0 and writes nothing,** to either output: also when Python is
  missing, when the copy of the script is gone and when `note` fails.

**`note`**

- **It writes one noted state** into the states folder, starts `send` apart from git's
  command, and returns without waiting for it. `send` gets no input and no output, and
  lives on when git's command ends.
- **It takes the time and reads the branches under one lock,** on the file `note-lock`
  of the states folder, held only for that. So the order of the files' names is the
  order in which the branches were read.
- **It waits for that lock 2 seconds at most,** then notes without it. A `note` that was
  stopped while it held the lock would otherwise hang every other command of git.
- **A noted state is a file of JSON** with `branches`, as a state has them, each with
  `name`, `remote` for a remote's branch, and `tip`; and with `command`, the id of
  git's process, when the hook gave one.
- **The branches are** every name under `refs/heads/` and `refs/remotes/` that is not a
  pointer to another name. `refs/remotes/origin/HEAD` is such a pointer when git made
  it.
- **Their order:** the branch that is checked out where the command ran, when one is;
  then the clone's other branches; then the remotes' branches. Each of the two groups
  is in the order of their full names, compared as plain text.
- **During a rebase no branch is checked out** when the hook runs. The rebased commits
  then get the first branch by name that has them, which is their own unless the rebase
  moved several branches.
- **A remote's branch is split** into `remote` and `name` at the longest name of
  `git remote` that its name starts with, followed by `/`. With no such remote, it is
  split at the first `/`.
- **The file's name** is the time it was noted, in nanoseconds since 1970 written with
  20 digits, a hyphen, the id of `note`'s own process, and `.json`. The time is the
  present one, or one more than that of the newest noted state, whichever is greater:
  a clock that steps back does not turn the order around. It is written under
  another name first and renamed, so that `send` never reads half a file.
- **It does nothing** when `registration.json` is not there, or when the clone is
  shallow by now.
- **It exits 0 and writes nothing,** whatever happens.

**`send`**

- **One `send` works at a time.** It takes a lock on the file `lock` in the states
  folder, and a second one waits for it. So `send`, run by hand, returns when no noted
  state is left: a test waits for the sending that way.
- **It goes through the noted states oldest first,** by their files' names, until none
  is left. For the oldest:
  1. When it has a `command`, `send` waits until that process has ended, for 30 seconds
     at most.
  2. It then takes the noted states that follow it without a break and have the same
     `command`, removes all of them but the last, and sends that last one. So one
     command of git gives one state: a push of two branches is one push.
  3. It asks `GET /projects/{project}/repository` for the tips the portal has.
  4. It sends the state with these `commits`: every commit reached from the state's
     tips and from none of the portal's tips that the clone has, a parent before its
     children. Each has its id, its parents, its whole message, its author's name and
     the committer's time with its offset.
  5. Answered 200, the noted state is removed.
  6. Answered 409, it sends the state once more, with every commit reached from the
     state's tips. Whatever the answer then, the noted state is removed.
  7. Answered anything else, the noted state is removed.
  8. Not answered at all, at step 3 or later: every noted state is removed, and `send`
     ends. A call that takes more than 60 seconds in all, from its start to the
     end of its answer, counts as not answered. A test sets another limit, in seconds,
     in `PORTAL_SCRIPT_TIMEOUT`. Since AP-90 this step comes only after the tries of
     "Trying again" below.
- **Whatever else fails while a noted state is worked on,** such as a command of git, a
  tip the clone no longer has or a file that cannot be read: that noted state is
  removed, and `send` goes on with the next.
- **What git gives as text is read as UTF-8,** and what is not UTF-8 in it is replaced
  by the mark Unicode has for that. An author's name that is empty is sent as
  "(no name)", since the portal takes no empty one.
- **The calls go straight to the portal,** whatever proxy the machine has set.
- **What went wrong is one line** in the file `last-error` of the states folder: the
  time and what happened. It is written anew each time, and removed when a state is
  answered 200.
- **It exits 0 and writes nothing else,** whatever happens.

**Trying again**

Added on 2026-12-06, with AP-90. It changes step 8 above, and the cases of a portal that
is down in "Cases the tests have" below: those hold after the last try, and with no
further try set. On that day a commit was pushed and the portal's service
restarted right after, as a session does at its end. The push's state reached the portal
while it was down and was dropped, and the Project page read "1 commit not pushed" for a
commit that was pushed, until the script was run by hand.

- **A call that does not reach the portal is tried again,** in `send` alone. It does
  not reach the portal when the connection is refused, or breaks before the whole
  answer has come. A call that takes longer than the limit is not tried again: step 8
  holds for it at once, as before, so a portal that hangs costs one limit and no more.
- **What is tried again is steps 3 to 7,** for the state that step 2 chose: the last
  noted state of the oldest one's command. Steps 1 and 2 are not done again. That
  state's file stays in the states folder until one of steps 5 to 8 removes it.
- **It waits 2 seconds before the second try, 5 before the third and 15 before the
  fourth.** The count of tries is the count of waits plus one: four tries and 22
  seconds of waiting at most, for one state. A restart of the portal's service takes a
  few seconds.
- **The tries are counted for one state,** over all its calls: the reading of the
  portal's tips at step 3, the sending at step 4 and the second sending at step 6. A
  call that is answered does not start the count anew. So a portal that answers step 3
  and breaks the connection at step 4 each time is given up after the last try.
- **After the last try that does not reach the portal,** step 8 holds as before: every
  noted state is removed, and `send` ends.
- **A call that is answered, with any status, is not tried again:** steps 5 to 7 hold.
- **The next state starts with its own first try.**
- **`last-error` is written at each try that does not reach the portal,** with the same
  line as before. It is removed, as before, when a state is answered 200.
- **`send` reads the registration anew before each further try.** So when `install` gave
  the clone another address while `send` waited, the next try goes to that address.
  `install` writes the registration under another name first and renames it, as a
  noted state is written, so that a try never reads half a file.
- **`send` holds its lock while it waits.** A state noted meanwhile is sent after the
  one that waits, oldest first. A `send` run by hand still returns only when no noted
  state is left, so it can take the 22 seconds too.
- **`install` makes one try of its own, as before,** whatever the waits: a human waits
  for its line. When a `send` that the hook started is waiting, `install` waits for it
  to end first, for 22 seconds at most, and then says its line as before.
- **Git's command is not slowed:** `send` runs apart from it.
- **A test sets other waits** in `PORTAL_SCRIPT_WAITS`: seconds, separated by commas,
  one for each further try. An empty value means no further try. The value is split at
  each comma, and each part must be a number that Python's `float` reads, finite and
  not below 0. One part that is not makes the whole value unreadable, and the waits
  above are used: `2,5,` and `2,x` are unreadable, and ` 2, 5` is read.
- **The tests run with no further try,** by an empty `PORTAL_SCRIPT_WAITS` among the
  settings every test's command of git and of the script gets. A test of trying again
  sets its own waits. So the tests of a portal that is down, from before AP-90, expect
  what they expected and take as long as they took.
- **A push that arrives on a later try** stands in the feed at the time the portal
  learned of it, as every push does.

Cases the tests have, in `test/templates/sending.test.ts`, and the two of `install` in
`test/templates/install.test.ts`, each with waits the test sets. The helpers gain what these need: a way to give a command of git the test's own
settings, and a reply of the stand-in portal that breaks the connection, so that calls
that do not reach it can be counted.

- the portal is down at the first try and up at a later one: the state is sent, no
  noted state is left, and `last-error` is gone. The test starts the portal once
  `last-error` is there;
- a commit, then a push, both noted while the portal is down, and the portal up at a
  later try: the portal has the commit and records the push, as when it was up;
- the stand-in breaks every connection: it is called once for each try, four times
  with three waits, then every noted state is removed and `last-error` says the portal
  did not answer;
- the stand-in answers the reading of the tips and breaks the connection of the
  sending, each time: with three waits it gets four sendings, then `send` ends;
- a 409, then a broken connection at the second sending: it is tried again, within the
  same count;
- the stand-in answers 500 with the first part of its text and then breaks the
  connection: it is tried again, as a connection broken before any answer is;
- two noted states of two commands, and the stand-in breaks the first state's first
  sending only: the second state still has all its tries, shown by breaking its
  sendings each time and counting them;
- a call that takes longer than the limit is made once, whatever the waits;
- a state noted while `send` waits is sent after the one that waits;
- a call answered 400 or 500 is not tried again;
- an empty `PORTAL_SCRIPT_WAITS`: one try;
- `2,x` and `2,5,` as the value: the waits above, shown by a second call that comes
  no sooner than 2 seconds after the first;
- ` 0.1, 0.1` as the value: it is read, shown by three calls in all;
- `install` against a portal that does not answer makes one try, whatever the waits;
- `install`, with another address, while a `send` waits on a portal that is down: its
  line comes after that `send`'s next try, and says the count of commits. The test
  fails when `install` does not wait for that `send`, and when the try goes to the
  older address.

A test of trying again does not lean on a second's room: where it must act between two
tries, the wait it sets leaves it 3 seconds or more, or the stand-in holds the answer
until the test lets it go. These tests run at the same time, so the longer waits do not
add up.

So a commit or a push made while the portal is down for longer than these tries is never
sent as a state of its own. The next state that is sent brings every commit the portal
lacks, and those that a remote's branch has by then arrive pushed, as "What counts as a
push" says.

**What it costs a command of git**

- **About 85 milliseconds for each branch that the command moves,** measured on
  2026-12-05: the hook starts Python once for each. A commit moves one. A push of 100
  branches takes about 8 seconds more than without the hook. Making it cheaper is left
  to a work item of its own.

**What git does not tell**

- **A push to an address,** in place of a remote that has a name, moves no branch that
  the clone knows. Its commits read "not pushed" until a fetch from a named remote
  brings that branch.
- **A clone with hooks of its own:** `install` refuses when `core.hooksPath` is set, and
  when the hooks folder has a `reference-transaction` already. Other hooks do not
  matter.
- **A shallow clone:** `install` refuses, and `note` does nothing.

**In the code and the docs**

- **The tests are in `test/templates/`.** They run the script in clones made for the
  test, against a portal that listens on a free port, and for the answers a real portal
  never gives, against a stand-in. A test waits for the sending by running `send`
  itself.
- **The docs that change with it:**
  - [capture](capture.md): "No hooks" is narrowed to hooks that watch a Claude Code
    session, and the script joins the pieces;
  - [the API and MCP surface](api-and-mcp.md), "Setting up a repository": the step
    that installs the script;
  - [running the portal](../running/running.md): where the script keeps its states and
    its last error, and how it is installed and removed;
  - "Decided when building" and "Left out" below.

**Cases the tests have**

- **Install in a clone with commits,** some of them pushed: the portal has every commit
  that a branch has, and those of the remote's branch arrived pushed.
- **Install in an empty clone,** then the first commit: it reaches the portal.
- **Install from inside a worktree,** and a second time: both work, and the hook is one.
- **Each refusal of `install`,** in its order, with nothing changed. Git older than 2.28
  is tried with a stand-in for git.
- **Each of the three lines `install` ends with:** the portal answers, does not answer,
  and answers 404 for a project that does not exist.
- **A commit:** it reaches the portal as `not-pushed`, on the branch it was made on.
- **A push:** one `push-recorded`.
- **A push of two branches in one command:** one `push-recorded`, with both branches.
- **A commit and a push with nothing between them:** the commit is recorded as not
  pushed first, then the push.
- **An amend:** the commit from before reads `on-no-branch`.
- **A rebase of three commits:** the new commits are on their branch, the ones from
  before read `on-no-branch`, and nothing was noted for the steps.
- **A fetch that brings commits:** they arrive pushed, with no `push-recorded`.
- **A remote's branch removed by a fetch with `--prune`,** and a branch of the clone
  deleted: the portal no longer has them.
- **A commit on no branch,** with `HEAD` detached: nothing is noted.
- **The pointer `origin/HEAD`** is in no state.
- **A commit in a worktree of the clone** reaches the portal, on the worktree's branch.
- **A commit by an author with an empty name,** and one whose message is not UTF-8:
  both reach the portal.
- **The portal is down:** git's command succeeds and writes nothing more than without
  the hook, no noted state is left, and `last-error` has its line. With the portal up
  again, the next commit brings both commits, and `last-error` is gone. Since AP-90
  this is so with no further try set, as the tests run, and otherwise after the last
  try: "Trying again" above.
- **Python is missing,** and the copy of the script is gone: git's command succeeds and
  writes nothing more.
- **Answered 409:** the state is sent a second time with every commit; answered 409
  again, it is removed and the next noted state is still sent. The same for 400.
- **A call that outlasts the limit** counts as not answered.
- **A noted state whose tip the clone lacks** is removed, and the next is still sent.
- **Two `send` at once:** the second waits, and each state reaches the portal once.
- **A proxy set in the environment** is not used.
- **`uninstall`,** then a commit: nothing reaches the portal. `uninstall` with a hook
  that is not the script's refuses.

### The pages (AP-58)

Written on 2026-12-06, before the code. "Where they are shown" above says what each page
shows. These rules add what it leaves open. The pages read the answers that AP-64 built:
no address, no answer and no event changes with them.

**The Activity page: the feed**

- **The column "Session" is headed "Who".** A line's who reads:

  | The entry | Its who |
  | --- | --- |
  | Any of the kinds from before, with a `session` | "session 14". Until now the cell held the number alone, "14". |
  | Any of the kinds from before, with no `session` | "an API caller", as before. |
  | `commit-recorded` with a `session` | "session 14" |
  | `commit-recorded` with no `session` | its `author`, as it is |
  | `commits-arrived-pushed` and `push-recorded` | nothing: the cell is empty |

- **The three kinds are shown.** The page leaves out no entry of the answer any more: a
  feed of 50 entries shows 50 lines.
- **The mark** at the start of the line is the word "commit" for a `commit-recorded` and
  for a `commits-arrived-pushed`, and the word "push" for a `push-recorded`. Both are
  violet.
- **The time** is the entry's `at`, written as on the other lines.
- **A `commit-recorded` reads** "committed 7aa737f on main: " and then its `message`:
  - "7aa737f" is the first seven characters of `commit`. It is no link. Since AP-94, a commit's id leads to the commit on GitHub,
    it is a link when the entry has `web`.
  - **The branch** is its `name`, with its `remote` and a slash before it when it has a
    `remote`: "origin/main". An entry with no `branch` leaves " on main" out:
    "committed 7aa737f: " and the message.
  - **The message** is shown as text. An id in it is no link, and a character such as
    "<" is shown as it is. Since AP-93, the feed's lines name their work item, each id
    of the entry's `items` is a link where it stands in the message.
  - **An empty `message`** leaves the colon and the space after it out too: "committed
    7aa737f on main".
  - **With `namesNoWorkItem`,** " (names no work item)" follows, after a space, as the
    last thing of the sentence. The brackets and the words in them are muted, as a
    title in brackets is in the feed. After an empty message: "committed 7aa737f on
    main (names no work item)".
  - **A `commit-recorded` never has a branch of a remote:** such a commit arrived
    pushed, and is counted in a `commits-arrived-pushed`. "origin/main" is seen in a
    push's line, and on the Item page.
- **A `commits-arrived-pushed` reads** "61 commits arrived that were already pushed".
  With a `count` of 1: "1 commit arrived that was already pushed".
- **A `push-recorded` reads** "3 commits were pushed to origin/main". With a `count` of
  1: "1 commit was pushed to origin/main". Its `branches` are written as a commit's
  branch is, in the order of the answer: two as "origin/main and origin/next", three or
  more as "origin/a, origin/b and origin/c".
- **None of the three is under a work item's heading.** Its line stands alone, and ends
  the group of lines above it, as any line with no work item does. A commit's line
  names its work item only inside its message. Since AP-93, the feed's lines name their
  work item, the feed has no groups and no headings, and an id of a work item inside
  the message is a link.
- **A work item's history has none of the three,** as "How they are recorded" says. The
  History section of the Item page, of the Slice page and of the Epic page stays as it
  is.

**The Project page: the head**

One line, directly after the three counts of work items and before the section Now. It
is written from `commitsNotPushed` of `GET /projects/{project}`:

| `commitsNotPushed` | The line |
| --- | --- |
| absent | "Commits: no data." |
| `count` 0 | "No commit waits to be pushed." |
| `count` 3, one entry in `branches`: main with 3 | "3 commits not pushed, on main." |
| `count` 1, one entry in `branches`: main with 1 | "1 commit not pushed, on main." |
| `count` 5, two entries: main with 3, next with 4 | "5 commits not pushed: 3 on main, 4 on next." |
| `count` 1, two entries: main with 1, next with 1 | "1 commit not pushed: 1 on main, 1 on next." |
| `count` 3, no entry in `branches` | "3 commits not pushed." |

- **"commit" or "commits" follows the `count` alone.** The parts after the colon are a
  number and a branch, with no noun.
- **The branches are in the order of the answer,** each with a comma and a space before
  the next. They are branches of the clone, so each is written by its `name` alone.
- **The last row cannot come from the portal:** a commit that is not pushed is one that
  a branch of the clone has. It is in the table so that the page's code has one way to
  write it, and it has a test.
- **The first two lines are muted,** as a section with nothing in it is: they have the
  class `muted`, and a test pins it. The other five do not have it.

**The Item page: the section "Commits"**

It stands after Defects caused and before History, on a work item of any kind and any
status. It is written from `commits` of `GET /projects/{project}/items/{item}`, in the
order of the answer, which is oldest first.

- **The heading** is "Commits", followed by the count of the commits when there is one
  at least, as the headings of Notes and of Findings are.
- **With no commit** the section is the heading and the muted line "No commits."
- **With commits** it is a table, one row for each:

  | Column | What the cell holds |
  | --- | --- |
  | Time | The commit's `at`, the time git gives it, written as the other times of the page: the clock time, with the date before it when it is not the day the page was loaded. |
  | Commit | The first seven characters of its `id`. It is no link. Since AP-94, a commit's id leads to the commit on GitHub, it is a link when the commit has `web`. |
  | Branch | Its `branch`, written as in the feed. Empty when the commit has none. |
  | Message | Its `message`, as text. An id in it is no link. Empty when the message is empty. |
  | Who | "session 13" when it has a `session`, its `author` when it has none. |
  | State | A mark: "pushed" for `pushed`, green; "not pushed" for `not-pushed`, amber; "no longer on a branch" for `on-no-branch`, grey. |

- **No row reads "(names no work item)":** each commit of the section names the work
  item of the page.
- **When a commit was pushed is not shown,** as "Left out" says.

**The Slice page, the Epic page and the Projects page** show no commit. The answers of
a slice and of an epic have none.

**In the code and the docs**

- **The tests are in `test/pages/`.** Each rule above has a test that fails when the
  rule is taken out. A test pins what a page decides and says, the class `muted`
  included. The colour of a mark gets none.
- **The tests of the feed from before** pin a session's who as the number alone. They
  change to "session 1".
- **Cases the tests have,** beside one for each rule:
  - a feed with one entry of each of the three kinds between two lines of one work
    item: five lines, and no heading of a group;
  - a commit's line with a session and one with none, and a line from before with a
    session and one with none;
  - a commit's line with no branch, one with an empty message, one with an empty
    message that names no work item, and one whose message holds "<b>" and "AP-1";
  - a push to one branch, to two and to three, of 3 commits and of 1 commit;
  - commits that arrived pushed, 61 of them and 1;
  - each of the seven lines of the Project page;
  - a work item with no commit: the heading with no count, and "No commits.";
  - a work item with three commits, one in each state: the heading with its count, and
    the three marks;
  - on the Item page, a commit with a session and one with none, a commit on a branch
    of the clone, one on a remote's branch and one with no branch, a commit with an
    empty message, and a commit made on another day than the page was loaded.
- **The test that pins what the Activity page leaves out** is taken out with the rule:
  "the feed leaves out commits and pushes, and shows its other lines".
- **The docs that change with it:**
  - [the pages](pages.md): the Feed's row, what the feed lists and the marks for what
    happened, for the Activity page; the line on commits, for the Project page; the
    section "Commits" in the list and in the order of the sections, for the Item page;
    "Who did something"; and a commit's state among the marks and their colours;
  - [the API and MCP surface](api-and-mcp.md): the sentence that the Activity page
    leaves the three out.

### A commit's link to GitHub (AP-94)

Settled on 2026-12-06, with AP-94, at the human's word: a commit's short id in the feed
and on a work item's page was text, and the human wanted to reach the commit's changes
in one click. Until then "Left out" below named this link.

The portal reads no repository, and it does not know where a remote is. So the
repository's script tells it, in each state, the web address of each remote that is on
GitHub. The portal keeps it, and gives a pushed commit the address of its page.

**What the script sends**

- **A state's body gains `remotes`:** a list with one entry for each remote of the clone
  whose address is on GitHub, in the order of their names, compared as plain text. Each
  entry has `name`, the remote's name, and `web`, its web address. With no such remote
  the list is empty. The script sends `remotes` in every state.
- **The script reads a remote's address** with `git remote get-url` and the remote's
  name, as git prints it, without the line break at its end. A remote for which that
  command fails is left out.
- **A remote with no address in the clone's settings** does not make that command fail:
  git, seen with 2.53, prints the remote's name in place of an address. A name is not
  on GitHub, so the remote is left out all the same. Only a remote that has no address
  and is named like an address on GitHub would be sent, with the web address its name
  gives. That is accepted.
- **When git cannot list the remotes,** the try fails as any command of git that fails
  while a noted state is worked on, by "Whatever else fails" of AP-65: the noted state
  is removed, and `send` goes on with the next. No `remotes` is sent for it, so the
  portal's remotes stay as they are.
- **An address is on GitHub** when the whole of it has one of these four forms. `OWNER`
  and `REPO` are each one or more characters out of the letters A to Z and a to z, the
  digits, ".", "_" and "-". `USER` is one or more characters, none of them "/", "@",
  "?", "#" or whitespace, and in the fourth form none of them ":" either. Where `USER`
  stands it may be left out with its "@". The host is `github.com`, in capitals or
  not: each of its letters is the plain letter, small or capital, and no other
  character that a language counts as the same letter, such as a dotless "ı". The
  scheme, such as `https://`, is in small letters.

  | Form | Such as |
  | --- | --- |
  | `https://USER@github.com/OWNER/REPO`, and the same with `http://` | `https://github.com/ada/engine.git` |
  | `ssh://USER@github.com/OWNER/REPO`, and the same with ":" and one or more digits after the host | `ssh://git@github.com:22/ada/engine` |
  | `git://github.com/OWNER/REPO` | `git://github.com/ada/engine.git` |
  | `USER@github.com:OWNER/REPO` | `git@github.com:ada/engine.git` |

- **After `REPO` may stand one "/",** which is not part of it. A `REPO` that then ends
  with ".git" loses these four characters, once. With nothing left of it, the address
  is not on GitHub.
- **An `OWNER` or a `REPO` that is "." or ".."** is not on GitHub, the `REPO` as it is
  after ".git" is taken away. GitHub has no such name, and a link with it would lead
  elsewhere.
- **Why `USER` is so narrow:** git reads `a:b@github.com:ada/engine` as the host "a",
  and an address with "?" or "#" before the "@" ends its host there. Neither is on
  GitHub.
- **`USER` may hold a password or a token,** as in `https://ada:secret@github.com/…`.
- **The web address** is `https://github.com/`, then `OWNER`, "/", and `REPO`, both as
  they are written in the address.
- **Nothing else of an address leaves the clone:** no user name, no password, no token,
  and nothing of an address that is not on GitHub.
- **Any other address is not on GitHub:** another host, such as `gitlab.com` or
  `github.com.example.org`; a path in a folder; one part after the host, or three; a
  port after the host of an `https://` address; a scheme in capitals.
- **The addresses are read anew at each try to send a state,** at the try's start,
  before the script asks the portal where its branches stand. A noted state holds no
  remotes. The two sendings of one try, the second with every commit after a 409, hold
  what was read at its start, also when a remote changes between the two.
- **An address that changes while no branch moves** is not noticed: `git remote add` and
  `git remote set-url` move no branch, so git runs no hook. The portal learns of it with
  the next state, or at once when `install` is run again.
- **A remote renamed between the noting and the sending of a state** is sent under its
  new name, while the state's branches still have the old one. Its commits have no link
  until the next state. That is accepted.
- **What each command of the script does now:** `note` is as it was. `send` and
  `install` send `remotes`, since both send through the same steps. `uninstall` tells
  the portal nothing, and the portal keeps the remotes it has.

**What the body takes**

In the body of `POST /projects/{project}/repository`, beside `commits` and `branches`:

- **`remotes`** may be left out. When it is there it is a list, which may be empty. Each
  entry has:
  - `name`, needed: text of at least one character;
  - `web`, needed: text that is, as a whole, `https://github.com/`, then one or more
    characters out of the letters A to Z and a to z, the digits, ".", "_" and "-", then
    "/", then one or more of the same characters. Nothing follows, a "/" neither.
    Neither of the two parts is "." or "..".
- **The body does not fit** when `remotes` is of another type than a list, when an
  entry lacks a field or has one of another type, when a `web` is not written so, or
  when two entries have the same `name`. It is refused with 400, as any body that does
  not fit: before an unknown project and before a missing commit. Nothing is recorded.
  The tests pin the status and that nothing was recorded, not the refusal's words.
- **Whatever else an entry holds is not read.**

**What a state records**

- **`remote-recorded`,** a new kind of event. Its details are `remote`, the remote's
  name, and `web`, its web address. A remote that is gone has no `web`.
- **A state with `remotes` adds,** after all its other events, the push included:
  - one `remote-recorded` with `web` for each entry of `remotes` that the portal does
    not have, or has with another `web`, in the order of `remotes`;
  - then one `remote-recorded` with no `web` for each remote the portal has and
    `remotes` lacks, in the order of their names, compared as plain text, so "Z" comes
    before "a".
- **The portal has a remote** when the last `remote-recorded` of that name in the
  project has a `web`.
- **"Another `web`" is another text.** Nothing is trimmed, and a capital letter differs
  from a small one.
- **A state with no `remotes`** adds no `remote-recorded`, and the remotes stay as they
  are. It is a state of a copy of the script from before AP-94.
- **A state that changes no remote adds no `remote-recorded`.** With no new commit and
  no branch moved either, it adds no event, as before.
- **All the events of one state are added together, or none.** A state refused for a
  missing commit records no remote.
- **A remote that is gone and comes back** is recorded anew, with its `web`.
- **The actor** is a caller of the API, as for the state's other events.
- **A `remote-recorded` is no entry of the feed.** It names no work item, no slice and
  no epic, so it is in no history. The `events` address answers it, as every event.
- **A remote is of its project.** Two projects can each have a remote "origin".

**What is worked out**

- **A remote has a commit** when one of its branches has it, as "What is kept" says, from
  where the branches stand now.
- **A commit has a web address** when a remote that has it is one the portal has. It is
  that remote's `web`, then `/commit/`, then the commit's id, all 40 characters.
- **Of several such remotes,** the first in the order of their names, compared as plain
  text.
- **A commit that is not pushed, or is on no branch, has none.** Neither has a pushed
  commit whose remotes the portal does not have.
- **What it costs is kept small,** since the Activity page asks every 5 seconds. For a
  project with no remote nothing is worked out. For the feed it is worked out for the
  commits among its 50 entries alone, not for every commit of the project. A commit's
  branches are looked up once for its state and its web address together.
- **It is worked out when an answer is made,** from the remotes and the branches as they
  are now. A commit gains it when it is pushed, and loses it when its remote's branch
  is gone or its remote is.

**What the addresses answer**

- **`GET /projects/{project}/repository`** gains `remotes`: each remote the portal has,
  with `name` and `web`, in the order of their names, compared as plain text. With none
  it is an empty list. `POST` answers the same, as it is after the state is taken.
- **`GET /projects/{project}/commits`** and the `commits` of a work item: a commit that
  has a web address gains `web`. One that has none has no `web`.
- **The feed's `commit-recorded` entry** gains `web` in the same way, as the commit is
  now, not as it was when the entry happened. The entries of commits that arrived
  pushed and of a push gain nothing: they name no single commit.

**The pages**

- **A commit's short id is a link when the commit has `web`:** in its line of the feed,
  and in the column "Commit" of the Commits section of a work item's page.
  `<a href="https://github.com/ada/engine/commit/7aa737f…" rel="noreferrer">7aa737f</a>`,
  with the whole id in the address and the short one as the text.
- **With no `web` the short id is text,** as before.
- **The page links only a `web` that is a repository on GitHub, `/commit/` and the id.**
  Since AP-138 the part before its last `/commit/` must be of the form the repository
  address checks, `https://github.com/`, an owner, `/` and a repository, as a path's
  link checks it: one check for both. Until then any `web` that started with
  `https://github.com/` was linked. Another one is a case the answer cannot give, since
  the portal takes in no other. Its short id is text.
- **The link opens in the same tab,** as every link of the pages. It is the first link
  that leaves the portal.
- **Nothing else of the line or the row changes.**

**A clone with an older copy of the script**

- **It sends no `remotes`,** so its project has no remote and its commits have no link.
- **Running `install` again brings the copy up to date,** as it does for a repository
  moved to another project. The state it sends at once has the remotes.
  [Running the portal](../running/running.md) says so.

**In the code and the docs**

- The records gain the event `remote-recorded` and the thing "Remote".
- In the record's code, a state that is taken has `remotes`, left out or a list of
  `name` and `web`. What the record answers of a repository has `remotes`, and a commit
  it answers has `web` when it has one: every commit of a project, and those of a work
  item.
- The API's part "The repository and its commits" gains `remotes` and `web`.
- The pages' rules for a commit's line of the feed and for the Commits section say that
  the short id is a link when the commit has `web`.
- "Left out" below no longer names the link, and names the remotes of other hosts.

**Cases the tests have**

- **The script, each address form:** `https://` with and without ".git"; with a user;
  with a user and a password, of which nothing is sent; `http://`; `ssh://` with a user,
  and with a port; `git://`; the form `git@github.com:`; the same with no user; a "/"
  at the end; "GitHub.com" in capitals; an owner and a repository with ".", "_" and "-"
  and with capitals, kept as written; a repository "engine.git.git", which is
  "engine.git".
- **The script, a user that is too wide:** `a:b@github.com:ada/engine`,
  `https://x?@github.com/ada/engine` and `https://x#@github.com/ada/engine` are not on
  GitHub.
- **The script, not on GitHub:** `gitlab.com`; `github.com.example.org`;
  `example.org/github.com/ada/engine`; a path in a folder; one part after the host;
  three parts; `https://github.com:8443/ada/engine`; a repository that is ".git" alone;
  an owner of ".."; a repository of "." and of "..git"; `ssh://git@github.com:/ada/engine`
  with no digit; `HTTPS://github.com/ada/engine`.
- **The script, in a clone:** a clone with one remote on GitHub and one in a folder
  sends the first alone; two remotes on GitHub are sent in the order of their names; a
  clone with no remote on GitHub sends an empty list; `install` sends the remotes in
  its first state; a state noted before a remote was added is sent with it; a remote
  with no address in the clone's settings is left out, and the others are sent.
- **The script, a remote that changes after the try's start:** the stand-in for the
  portal adds a remote to the clone before it answers where its branches stand, and the
  sending that follows does not have it.
- **The script, a host that only looks like GitHub's:** `https://gıthub.com/ada/engine`,
  with a dotless "ı", and `https://GİTHUB.com/ada/engine`, with a dotted capital, are
  not on GitHub.
- **The script, a remote that changes between two sendings:** the stand-in for the
  portal adds a remote to the clone before it answers the first sending with 409, and
  the second sending has the `remotes` of the first.
- **The script, from a clone through to the answer:** a clone whose remote has an
  address on GitHub to fetch from and its folder to push to, set with `pushurl`. After a
  commit and a push, the portal's answer of the commits has the commit's `web`.
- **The door:** a state with `remotes` is answered 200 with them; one with no `remotes`;
  an empty list; `remotes` that is no list; an entry with no `name`, with no `web`, with
  an empty `name`; a `web` of `http://`, of another host, with one part, with three
  parts, with a "/" at its end, with a space, of `javascript:`; one name twice; each
  refused with 400 and with nothing recorded; 400 for `remotes` before 404 for an
  unknown project and before 409 for a missing commit. Also refused: a `name` that is a
  number, a `web` that is `null`, and a `web` whose owner is "..". An entry with a
  third field is taken, and the field is not read.
- **The record:** the lead's tests, in `test/record/remotes.test.ts`. They have the
  event's actor, the entries of the feed that gain nothing, and the feed's entry that
  loses `web` when its remote is gone.
- **The `events` address** answers a `remote-recorded`.
- **The answers:** `GET repository` and the answer of `POST` have `remotes`; `GET
  commits`, a work item's `commits` and the feed's entry have `web` for a pushed commit
  and none for one that is not pushed. The feed's entry loses `web` when the remote is
  gone.
- **The pages:** in the feed and in the Commits section, a commit with `web` has its
  short id linked, with `rel="noreferrer"` and the whole id in the address; one with no
  `web` has text; one with a `web` of another host has text; a `web` is escaped; the
  link has no `target`.
- **The tests of before that change,** since the answer of a repository gains
  `remotes`: in `test/api/repository.test.ts` the three that compare a whole answer, in
  `test/api/commit-answers.test.ts` the one that does, and in
  `test/record/commits.test.ts` the one that compares what the record answers of a
  repository. Each gains `remotes: []`. The stand-in portal's answer of a repository
  with nothing may stay as it is: the script does not read `remotes`.

## Left out

- **Pull requests.** The scope has them as later.
- **The files a commit changed and its lines,** and commits on a slice's page. The scope
  has both as later.
- **Several clones of one repository.** The portal takes the states as coming from one
  clone. A second clone that sends states would move the branches back and forth.
  Worktrees of one clone share its branches and its hook, and count as that one clone.
- **Tags, and commits that no branch has** when they are made.
- **A clone that holds only the newest part of its history.** Its oldest commits have
  parents that the clone lacks, and the portal refuses them. The script is not installed
  in such a clone.
- **A push to an address,** in place of a remote that has a name. Git moves no branch
  the clone knows, so the portal learns of it at the next fetch.
- **A clone that keeps its hooks elsewhere,** with `core.hooksPath`.
- **When a commit was pushed,** on a work item's page. The feed has the push.
- **A repository whose ids have 64 characters,** which git calls SHA-256.
- **A link from a commit to its page on GitHub.** No longer left out: AP-94, a commit's id
  leads to the commit on GitHub, added it on 2026-12-06.
- **A link for a remote of another host than GitHub,** such as GitLab.
- **Commits in the briefing.** An agent reads them from git.

## Decided when building

Settled on 2026-12-05, with AP-65: "The repository script and its hook" above has each.

- How the script keeps the states it noted until they are sent, and sends them in order.
- How the script finds the commits the portal lacks, from what
  `GET /projects/{project}/repository` answers.
- What a repository that already has hooks of its own needs at setup.

The rules in full, address by address, come with each work item, as in
[epics and slices](epics-and-slices.md).

## The questions

**Answered by the human on 2026-12-05**

1. **How does the portal learn of a commit or a push?** Git tells it, through a hook that
   runs one script. The portal reading the repository, and a tool the agent calls, were
   the other two.
2. **What becomes of "No hooks"?** It is narrowed to hooks that watch a Claude Code
   session.
3. **What if the portal is not running when a commit is made?** The commit goes through,
   and the next run of the script sends what is missing.
4. **What counts as a push?** The moment commits that the portal held as not pushed reach
   a remote. Not every attempt.
5. **What happens to a commit that is amended or rebased away?** It stays in the record
   and no longer counts as not pushed. The human agreed to a mark that reads "replaced".
   The design writes "no longer on a branch", since a commit whose branch was deleted
   reads the same and was not replaced.
6. **How is a commit tied to a session?** By the record: the session that held, at the
   commit's time, a work item the commit names.

**Changed after the reviewer's check, and agreed with the whole design**

- **"Not pushed" asks for any branch of a remote,** not for the branch's own remote, and
  the sum counts each commit once. The human's answer in the scope was "for each branch,
  the commits that its remote does not have yet, summed". The scope's row now says what
  this doc says.
