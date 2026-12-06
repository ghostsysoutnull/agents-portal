# Design: commits and pushes

Status: agreed on 2026-12-05. The six questions the human answered are at the end. A
reviewer checked it on the same day, before any code, and its 12 faults are corrected
here.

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
  registration,** so one place names them.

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

- **One state adds all its events together:** all of them, or none. They are added in
  this order: each `commit-recorded`, a parent before its children; then each
  `branch-moved`, in the order of the state's list, and those of branches that are gone
  after them, by name; then the `push-recorded`.
- **A commit the portal has is not recorded again.** A state that changes nothing adds no
  event.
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
| `GET /projects/{project}/repository` | Where the portal has each branch, and the commits that are not pushed. The script reads it to know which commits the portal lacks. |
| `GET /projects/{project}/commits` | Every commit of the project, newest first: what is kept of it, its state, its work items and its session. |

**What a state holds**

- **`commits`:** each with its id, its parents, its whole message, its author's name and
  its time. A parent comes before its children.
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
holds an author's name too.

- **A commit:** its who is its session, or its author's name when it has none. Its
  sentence is "committed 7aa737f on main:", then the first line of the message. An id
  inside that line is text, and is not linked. A marked commit has "(names no work
  item)" after it.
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
  the portal lacks.
- **The script fails for any other reason.** Git's command is not touched by it either.
- **Two states close together,** such as a commit followed at once by a push. Each is
  noted when it happens and they are sent one after the other, so an older state never
  arrives after a newer one.
- **The hook is gone,** or a clone was never set up. The portal cannot tell this from a
  repository with no new commits. The pages show what the last state said.

## What this changes in the other parts

Each is written into its own doc with the work item that builds it:

- **Records:** the three kinds of event, and the commit and the branch in "What the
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
  commit the portal lacks and moves no branch adds no event.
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
| `commit-recorded` | a `commit-recorded` without `arrivedPushed`; `at` is the event's time | `commit`, the full id; `message`; `author`; `branch` when the event has one, as `name` and `remote`; `session` when the commit has one, as above; `namesNoWorkItem` when it is so |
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
- **The Activity page leaves the three out** until AP-58, commits and pushes on the
  pages, builds their lines. It shows the other entries of the 50.

**In the code and the docs**

- **The event `push-recorded`** joins the kinds of event.
- **The tests stand where the rule is:** those of the record in `test/record/`, those of
  what the addresses answer in `test/api/`, the text of `look_up` in `test/mcp/`, and
  what the Activity page leaves out in `test/pages/`. Each can fail: for every rule
  above, a test that fails when the rule is taken out.
- **The docs that change with it:**
  - [the records](records.md): `push-recorded` among the kinds of event, and in the
    order of a state's events;
  - [the API and MCP surface](api-and-mcp.md): `commits` in what a work item answers,
    `commitsNotPushed` in "A project in answers", the three kinds of entry and their
    keys in the feed, and `workItems`, `namesNoWorkItem` and `session` on a commit in
    "The repository and its commits".
  - [the pages](pages.md): the feed of the Activity page can show fewer than 50 lines
    until AP-58.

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

## Left out

- **Pull requests.** The scope has them as later.
- **The files a commit changed and its lines,** and commits on a slice's page. The scope
  has both as later.
- **Several clones of one repository.** The portal takes the states as coming from one
  clone. A second clone that sends states would move the branches back and forth.
  Worktrees of one clone share its branches and its hook, and count as that one clone.
- **Tags, and commits that no branch has** when they are made.
- **A clone that holds only the newest part of its history.** Its oldest commits have
  parents that the clone lacks, and the portal refuses them.
- **When a commit was pushed,** on a work item's page. The feed has the push.
- **A repository whose ids have 64 characters,** which git calls SHA-256.
- **A link from a commit to its page on GitHub.**
- **Commits in the briefing.** An agent reads them from git.

## Decided when building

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
