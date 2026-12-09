# Design: commits and pushes

Status: agreed on 2026-12-05, and built. Rewritten on 2026-12-07, with AP-153, each
design doc says once what the portal does now: until then this doc held one block for
each work item, and git has that form. No rule changed in the rewriting. "In the code",
at the end, says which work item built what.

Part 9 of the design. It says how the portal learns of the commits and the pushes of a
project's repository, what it keeps of them and where they are shown, for "Link to code"
in the [scope](../scope/scope.md). It builds on [the records](records.md),
[capture](capture.md), [the API and MCP surface](api-and-mcp.md) and
[the pages](pages.md).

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
  portal, in the order it noted them: the commits the portal lacks, where every branch
  stood, and the remotes on GitHub. The portal never reads a repository.
- **One command of git is one state.** Git can run the hook many times in one command:
  once for each branch that a push moves. The script notes where every branch stands
  only the first time, keeps what the later runs moved, and sends one state: the
  branches as the command left them.
- **The agent does nothing.** There is no tool for it and no step in a skill. A commit
  made by the human in a terminal is recorded the same way.
- **The same script brings in the commits from before.** It is run once when the clone is
  set up, and sends every commit that a branch has, in one state.
- **The script takes the portal's address and the project from the repository's MCP
  registration,** when it is installed, so one place names them.

This narrows a rule of [capture](capture.md). "No hooks" was decided for hooks that watch
a Claude Code session, and it still holds for those. This git hook is the one exception.

## What is kept

**Of a commit**

| What | Which |
| --- | --- |
| Its id | The full id that git gives it. A page shows the short id: its first seven characters. |
| Its parents | The ids of the commits it follows. They are how the portal tells which branch has which commit. No page shows them. |
| Its message | The first line only: the text before its first line break, `\n` or `\r\n`, and the whole text when it has none. |
| Its author | The author's name. Not the email address. |
| Its time | When the commit was made, as git says: the committer's time, in whole seconds. |
| Its branch | The branch it was first seen on. |
| The ids it names | The ids of work items found in its whole message. |

Nothing of the code is kept: no file names, and no lines added or removed.

**Of a remote:** its name and its web address, when its address is on GitHub. Nothing
else of its address is kept. A remote is of its project: two projects can each have a
remote "origin".

**Of a branch:** its name, the remote it belongs to when it is a remote's branch, and the
commit at its tip. A remote's branch is written with its remote before it, as git does:
"origin/main". A branch of the clone is written by its name alone: "main". A pointer to a
branch, such as "origin/HEAD", is not a branch. A branch is one by its name and its
remote together: "main" of the clone and "main" of "origin" are two branches.

**A branch has a commit** when the commit is at its tip, or is reached from its tip by
going from commit to parent, over the commits the portal has.

## The states of a commit

A commit is in one of three states. Each is worked out from where the branches stand now.

| State | In answers | When |
| --- | --- | --- |
| Pushed | `pushed` | A remote's branch has it. |
| Not pushed | `not-pushed` | A branch of the clone has it, and no remote's branch has it. |
| No longer on a branch | `on-no-branch` | No branch has it, of the clone or of a remote. |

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

- **A state pushes a commit** when all of these hold:
  - the portal had the commit before the state;
  - its state was `not-pushed`, by where the portal had the branches before the state;
  - a remote's branch has it once the state is taken;
  - it was never pushed before: its `commit-recorded` has no `arrivedPushed`, and no
    earlier `push-recorded` has it.
- **Commits that arrive from a remote,** by a pull, were never held as not pushed. They
  are recorded as commits that arrived pushed. No push is recorded for them. The same
  holds for every commit a state itself brings, whether a remote's branch has it or not.
- **A push that failed** moves no branch of a remote, so nothing is recorded.
- **A push made while the portal was not running** is recorded when the portal next takes
  a state, and is shown at that time, not at the time of the push.
- **A commit made and pushed while the portal was not running** arrives pushed. No push
  is recorded for it.
- **A commit is in one push at most.** One that was pushed, lost its remote's branch and
  is pushed again gets no second push. A pull looks the same: a branch is pushed, GitHub
  merges it and removes the remote's branch, and the pull brings the merge. The portal
  cannot tell that from a push, so it records neither.
- **A commit that was `on-no-branch` before the state** is not pushed by it, though a
  remote's branch has it after.

A push has an event of its own, though it follows from the branches, because the log does
not otherwise say where one state ends and the next begins.

## A commit's work items and its session

Both are worked out each time an answer is made: the work items from those the project
has then, the session from the claims the record has then.

- **A commit names an id** when its message has it: the project's key, a hyphen and a
  number that does not start with 0, with no letter, digit or hyphen directly before it
  and no letter or digit directly after it. The key is matched as it is written, in
  capitals, and a letter is one of A to Z or a to z. The whole message is read, not only
  its first line. An id is taken once, in the order the ids appear.
- **An id that is no work item of the project is left out** of the commit's work items.
- **A commit is marked when none of the ids it names is a work item of the project,**
  and when it names none. The mark reads "names no work item".
- **A claim covers a commit** when the claim's beginning, cut to the whole second, is at
  or before the commit's time, and the claim is still held or its end, cut to the whole
  second, is after the commit's time. So a claim that ends in the commit's own second
  does not cover it, one that begins in it does, and a claim that began and ended within
  one second covers no commit.
- **A commit's session** is the session of the first claim that covers it: the commit's
  work items are tried in their order, and each one's claims oldest first. The claims of
  a work item are those that `GET /projects/{project}/items/{item}` answers under
  `claims`.
- **A commit's session can change from one answer to the next.** A claim still held
  covers a commit made after its session's last sign of life. When that session is then
  found dead, the claim ends at that last sign of life, and the commit has no session
  any more.
- **A commit with no session shows its author's name** where another shows its session.

## A commit's link to GitHub

A commit's short id in the feed and on a work item's page leads to the commit's page on
GitHub, at the human's word: one click to the commit's changes. The portal reads no
repository, and does not know where a remote is. So the script tells it, in each state,
the web address of each remote that is on GitHub. "The remotes it sends", under the
script below, says which addresses are on GitHub.

- **The portal has a remote** when the last `remote-recorded` of that name in the project
  has a web address.
- **A remote has a commit** when one of its branches has it, from where the branches
  stand now.
- **A commit has a web address** when a remote that has it is one the portal has. It is
  that remote's web address, then `/commit/`, then the commit's id, all 40 characters.
- **Of several such remotes,** the first in the order of their names, compared as plain
  text.
- **A commit that is not pushed, or is on no branch, has none.** Neither has a pushed
  commit whose remotes the portal does not have.
- **It is worked out when an answer is made,** from the remotes and the branches as they
  are now. A commit gains it when it is pushed, and loses it when its remote's branch
  is gone or its remote is.
- **What it costs is kept small,** since the Activity page asks every 5 seconds. For a
  project with no remote nothing is worked out. For the feed it is worked out for the
  commits among its 50 entries alone, not for every commit of the project. A commit's
  branches are looked up once for its state and its web address together.

## How they are recorded

Four kinds of event. Each is added by a state, and its actor is a caller of the API: the
commit's author and its session are not the event's "who".

| Kind | Added when | Details |
| --- | --- | --- |
| `commit-recorded` | the portal learns of a commit it does not have | `commit`, the id; `parents`; `message`, the first line; `author`; `at`, the commit's time; `names`, the ids its whole message names, each once, in the order they appear, a list that may be empty; `branch`, as `name` and, for a remote's branch, `remote`, left out when no branch of the state has the commit; `arrivedPushed`, `true` when a remote's branch has the commit once the state is taken, and left out otherwise |
| `branch-moved` | a branch stands at another commit than the portal has for it, is new, or is gone | `name`; `remote` when it is a remote's branch; `tip`, the commit at its tip, absent when the branch is gone |
| `push-recorded` | a state pushes at least one commit, as "What counts as a push" says | `commits`, the ids of the commits the state pushes, in the order their `commit-recorded` stand in the log, with no look at their time; `branches`, each remote's branch of the state that has at least one of them once the state is taken, as `name` and `remote` |
| `remote-recorded` | a state brings a remote on GitHub that the portal does not have or has with another web address, or lacks one the portal has | `remote`, the remote's name; `web`, its web address, absent when the remote is gone |

**One state adds all its events together:** all of them, or none. They are added in this
order:

1. each `commit-recorded`, for each commit of the state that the portal lacks, in the
   order the state has them: a parent before its children;
2. each `branch-moved` for a branch the portal does not have or has at another tip, in
   the order of the state's branches;
3. each `branch-moved` with no `tip`, for a branch the portal has and the state lacks:
   the clone's branches first, in the order of their names, then the remotes' branches
   in the order of their remotes and then of their names;
4. the `push-recorded`, one for the state;
5. each `remote-recorded` with `web`, for a remote of the state that the portal does not
   have or has with another `web`, in the order of the state's remotes;
6. each `remote-recorded` with no `web`, for a remote the portal has and the state's
   remotes lack, in the order of their names.

- **Names are compared as plain text,** here and wherever this doc puts names in an
  order: "Z" comes before "a".
- **A commit the portal has is not recorded again.** A state that brings no commit the
  portal lacks, moves no branch and changes no remote adds no event.
- **A branch that is gone and comes back** is new again: it gets a `branch-moved` with
  its `tip`. A remote that is gone and comes back is recorded anew, with its `web`.
- **"Another web address" is another text.** Nothing is trimmed, and a capital letter
  differs from a small one.
- **A state with no `remotes`** adds no `remote-recorded`, and the remotes stay as they
  are. It is a state of an older copy of the script.
- **The branches of a `push-recorded`** are in the order the branches are answered: by
  their remotes, then by their names. Such a branch always moved in this state, so the
  list is never empty: with its tip where it was, the commit would have been `pushed`
  before.
- **When it happened** is when the portal learned of it. The commit's own time is in the
  details.
- **None of the four is part of a work item's history,** though a `commit-recorded`
  names work items. The work item's page has its commits in a section of their own. A
  `remote-recorded` is no entry of the feed either. The `events` address answers all
  four, as every event.
- **The states of a commit and the count of commits not pushed are not recorded.** They
  are worked out from the commits and from where the branches stand.

**A commit's branch,** in `commit-recorded`, is the first branch in the state's list
that has the commit once the state is taken. The script lists the branch that is checked
out first, then the clone's other branches by name, then the remotes' branches by name.
So a commit just made gets the branch it was made on, and the commits brought in at setup
get the branch that was checked out then, where it has them.

**Where commits are listed in an order,** it is by their time, and where two have one
time, by the order they were recorded. "Newest first" turns both around. A rebase gives
a whole series one time, and this keeps the series in its order. The one exception is
the list of commits in a `push-recorded`.

## The addresses

No tool is added: an agent has nothing to do with commits on the portal.

| Address | What it does |
| --- | --- |
| `POST /projects/{project}/repository` | Takes a state of the repository from the script, and records what is new in it. |
| `GET /projects/{project}/repository` | Where the portal has each branch, the commits that are not pushed, and the remotes the portal has. The script reads it to know which commits the portal lacks. |
| `GET /projects/{project}/commits` | Every commit of the project, newest first: what is kept of it, its state, its work items and its session. |

**A state, in the body of `POST /projects/{project}/repository`**

- **`commits`** is needed: a list, which may be empty. Each entry has:
  - `id`, needed: text of 40 characters, each a digit or a letter from `a` to `f`;
  - `parents`, needed: a list of such ids, which may be empty;
  - `message`, needed: any text, the empty one included. It is the whole message;
  - `author`, needed: any text of at least one character;
  - `at`, needed: a time written as ISO 8601 text with `Z` or an offset, such as
    `2026-12-05T14:03:22Z`. It is kept as the same instant, written with `Z`, with a
    fraction of a second cut off.
- **`branches`** is needed: a list, which may be empty. It holds every branch of the
  clone and every branch of a remote that the clone knows. The list is whole each time:
  a branch the portal has and the list lacks is gone. Each entry has:
  - `name`, needed: text of at least one character;
  - `remote`: text of at least one character, or left out for a branch of the clone;
  - `tip`, needed: an id as above.
- **`remotes`** may be left out. When it is there it is a list, which may be empty, of
  each remote of the clone whose address is on GitHub. The list is whole each time, as
  that of the branches is. Each entry has:
  - `name`, needed: text of at least one character;
  - `web`, needed: text that is, as a whole, `https://github.com/`, then one or more
    characters out of the letters A to Z and a to z, the digits, ".", "_" and "-", then
    "/", then one or more of the same characters. Nothing follows, a "/" neither.
    Neither of the two parts is "." or "..".
- **A body does not fit** when a needed field is missing or of another type, when
  `remotes` is there and is no list, when an id or a `web` is not written so, when one id is twice in `commits`, when two entries of
  `branches` have the same `name` and the same `remote`, or when two entries of
  `remotes` have the same `name`. It is refused with 400, as any body that does not fit.
- **An unknown project** is refused with 404, after a body that does not fit, as in
  every write.
- **Whatever else the body or an entry holds is not read,** a `session` included. A
  state is no sign of life of any session, and takes no session.

**A commit that is missing**

- **Every commit a state names must be held or brought.** A parent of an entry of
  `commits` must be a commit the portal has, or an entry that comes earlier in
  `commits`. A branch's `tip` must be a commit the portal has, or an entry of `commits`.
- **Otherwise the state is refused with 409,** after a body that does not fit and an
  unknown project, and with the line "The portal lacks commit {id}: send every commit
  that a branch has." The id is the first that is missing: `commits` is gone through in
  its order and each entry's `parents` in theirs, then `branches` in its order.
- **An entry of `commits` that the portal has** is skipped, and its parents are not
  looked at.
- **Nothing is recorded from a refused state,** no remote either. The same state sent
  again, once it fits, records what it would have, a push included.

**What the addresses answer**

- **`GET /projects/{project}/repository`** answers 200 with:
  - `branches`: each branch the portal has, with `name`, `remote` when it has one, and
    `tip`. The clone's branches come first, in the order of their names, then the
    remotes' in the order of their remotes and then of their names;
  - `notPushed`: the ids of the commits that are not pushed, oldest first;
  - `remotes`: each remote the portal has, with `name` and `web`, in the order of their
    names. With none it is an empty list.
- **`POST /projects/{project}/repository`** answers 200 with the same, as it is after
  the state is taken.
- **`GET /projects/{project}/commits`** answers 200 with `commits`, newest first.
- **A project with no commit** answers with empty lists.

**A commit in answers** has:

- `id`, `message`, `author`, `at` and `state`;
- `branch` when it has one, as `name` and `remote` as in the event;
- `workItems`: each id it names that is a work item of the project, in the order it
  names them, as the work item's `id`, `kind` and `title`, as they are now. A list,
  which may be empty;
- `namesNoWorkItem`, `true` when `workItems` is empty, and left out otherwise;
- `session`, the number of the commit's session, left out when it has none;
- `web`, its web address, left out when it has none.

The ids it names, `names`, are not answered.

**What the other answers gain**

- **`GET /projects/{project}/items/{item}`** has `commits`: the commits that name the
  work item's id, oldest first, each as above. A list, which is empty for a work item no
  commit names. The other addresses that answer a work item do not have it, and neither
  does the text of the `look_up` tool.
- **`GET /projects/{project}`** has `commitsNotPushed`, with:
  - `count`, how many commits of the project are `not-pushed`, each counted once;
  - `branches`, each branch of the clone that has at least one of them, with `name` and
    `count`, the `not-pushed` commits that branch has, in the order of their names.

  It is left out while the portal has no commit of the project. With commits and none
  of them `not-pushed`, also when every commit is `on-no-branch`, it is `count` 0 and
  an empty `branches`. A commit that two branches of the clone have is counted once in
  `count` and once under each branch. `GET /projects` does not have it.

**The feed,** `feed` of `GET /projects/{project}/activity`, has three kinds of entry for
them. A `branch-moved` and a `remote-recorded` have none.

| `what` | When | Also has |
| --- | --- | --- |
| `commit-recorded` | a `commit-recorded` without `arrivedPushed`; `at` is the event's time | `commit`, the full id; `message`; `author`; `branch` when the event has one, as `name` and `remote`; `session` when the commit has one; `namesNoWorkItem` when it is so, and otherwise `items`, the ids of its work items; `web` when the commit has one |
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
- **A commit's entry is as the commit is now,** not as it was when the entry happened:
  its session, its work items and its `web`. So an entry loses `web` when its remote is
  gone.
- **The 50 entries are counted with them,** a `commits-arrived-pushed` as one.

## Where they are shown

The pages read the answers above, and nothing else.

**The Activity page,** in the feed. A line stands at the time the portal learned of the
commit or the push, written as on the other lines.

- **The column "Who":**

  | The entry | Its who |
  | --- | --- |
  | `commit-recorded` with a `session` | "session 14" |
  | `commit-recorded` with no `session` | its `author`, as it is |
  | `commits-arrived-pushed` and `push-recorded` | nothing: the cell is empty, since git does not say who pushed. It is not "an API caller" |

- **The mark** at the start of the line is the word "commit" for a `commit-recorded` and
  for a `commits-arrived-pushed`, and the word "push" for a `push-recorded`. Both are
  violet.
- **A `commit-recorded` reads** "committed 7aa737f on main: " and then its `message`:
  - **"7aa737f"** is the first seven characters of `commit`. It is a link to the
    commit's page on GitHub when the entry has `web`, as "The link" below says.
  - **The branch** is its `name`, with its `remote` and a slash before it when it has a
    `remote`: "origin/main". An entry with no `branch` leaves " on main" out:
    "committed 7aa737f: " and the message.
  - **The message** is shown as text: a character such as "<" is shown as it is. Each id
    of the entry's `items` is a link to its work item where it stands in the message:
    [the pages](pages.md), "A work item's id in a commit's message", has the rules.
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
  With a `count` of 1: "1 commit arrived that was already pushed". So the commits
  brought in at setup, and the commits of a pull, do not fill the feed.
- **A `push-recorded` reads** "3 commits were pushed to origin/main". With a `count` of
  1: "1 commit was pushed to origin/main". Its `branches` are written as a commit's
  branch is, in the order of the answer: two as "origin/main and origin/next", three or
  more as "origin/a, origin/b and origin/c".
- **A branch that moved and a remote that changed** have no line.

**The Project page,** in the head. One line, small and muted, after the counts of work
items and the links "Activity · Quality", written from `commitsNotPushed` of
`GET /projects/{project}`:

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
  number and a branch, with no noun. They can add up to more than the sum, since a
  commit that two branches have is counted under each.
- **The branches are in the order of the answer,** each with a comma and a space before
  the next. They are branches of the clone, so each is written by its `name` alone.
- **The last row cannot come from the portal:** a commit that is not pushed is one that
  a branch of the clone has. It is in the table so that the page's code has one way to
  write it.
- **The first two lines have the class `muted` themselves,** as a section with nothing
  in it has. The other five do not have it. All seven stand in the part of the head
  that is small and muted, so on the page each of them reads muted:
  [the pages](pages.md), "The look", has the head.

**The Item page,** in a section "Commits". It stands after Defects caused and before
History, on a work item of any kind and any status. It is written from `commits` of
`GET /projects/{project}/items/{item}`, in the order of the answer, which is oldest
first.

- **The heading** is "Commits", followed by the count of the commits when there is one
  at least, as the headings of Notes and of Findings are. It counts every commit, those
  no longer on a branch included.
- **With no commit** the section is the heading and the muted line "No commits."
- **The commits that a branch has,** pushed or not pushed, are a table, one row for each:

  | Column | What the cell holds |
  | --- | --- |
  | Time | The commit's `at`, the time git gives it, written as the other times of the page: the clock time, with the date before it when it is not the day the page was loaded. |
  | Commit | The first seven characters of its `id`. It is a link when the commit has `web`, as "The link" below says. |
  | Branch | Its `branch`, written as in the feed. Empty when the commit has none. |
  | Message | Its `message`, as text. An id in it is no link. Empty when the message is empty. |
  | Who | "session 13" when it has a `session`, its `author` when it has none. |
  | State | A mark: "pushed" for `pushed`, green; "not pushed" for `not-pushed`, amber. |

- **The commits no longer on a branch** are folded under one muted line after the table:
  "1 commit no longer on a branch", or "3 commits no longer on a branch". The fold is
  closed when the page loads, and opens at a click on that line. Open, it shows a table
  with the columns above but State, one row for each such commit, in the order of the
  answer. So a commit that was rebased or amended does not stand beside its twin as if
  something were lost, and a commit that was truly lost stays one click away.
- **With no commit on a branch** the section is the heading and the folded line alone.
  With no commit off a branch, there is no folded line.

- **No row reads "(names no work item)":** each commit of the section names the work
  item of the page.
- **When a commit was pushed is not shown,** as "Left out" says.

**The link** of a commit's short id, in the feed and in the column "Commit":

- **With `web`, the short id is a link:**
  `<a href="https://github.com/ada/engine/commit/7aa737f…" rel="noreferrer">7aa737f</a>`,
  with the whole id in the address and the short one as the text.
- **With no `web` the short id is text.**
- **The page links only a `web` that is a repository on GitHub, `/commit/` and the id.**
  The part before its last `/commit/` must be of the form the repository's address has:
  `https://github.com/`, an owner, `/` and a repository. It is one check for this link
  and for a path's link: [the pages](pages.md), "A path in a text (AP-138)". Another
  `web` is a case the answer cannot give, since the portal takes in no other. Its short
  id is text.
- **The link opens in the same tab,** as every link of the pages. It was the first link
  that leaves the portal.

**The Slice page, the Epic page and the Projects page** show no commit. The answers of
a slice and of an epic have none. **The Session page** shows the session's commits when
it is built, with AP-22, the Session page.

## The repository script and its hook

A reviewer checked these rules against git 2.53 before the code.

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
     Other hooks do not matter.
- **Otherwise it:**
  1. copies itself into the hooks folder as `agents-portal-repository.py`;
  2. writes the hook `reference-transaction` there, able to be run;
  3. makes the states folder, and writes the file `registration.json` into it, with
     `project` and `api`: the registration's `url` with `/api` in place of
     `/mcp/{project}`. It is written under another name first and renamed, so that a
     `send` never reads half a file;
  4. waits for a `send` that is still at work, as below, then notes the state as `note`
     does, with no command to wait for, and sends as `send` does, waiting for it to
     end. A `send` of an older copy of the script cannot read a noted state of the new
     form, so `install` notes only once it has ended.
- **It then says one of three lines and exits 0:**
  - "OK: the portal has {n} commits of this repository.", with the count of
    `GET .../commits`, when the state was answered 200;
  - "Installed. The portal did not answer: the commits are sent when a branch next
    moves.";
  - "Installed. The portal refused the commits: {what `last-error` holds}", for any
    other answer.
- **It makes one try,** whatever the waits of "Trying again": a human waits for its
  line. When the portal did not answer the sending, `install` asks it nothing more.
- **When a `send` that the hook started is still at work,** waiting to try again or
  not, `install` waits for it to end before it notes, for 22 seconds at most. When it
  is still at work after that, `install` notes all the same.
- **Run again, it writes the script, the hook and the registration anew,** and sends as
  before. This is how a repository is moved to another project or another address, and
  how an older copy of the script is brought up to date. Run from the copy in the hooks
  folder, it leaves that copy as it is.

**`uninstall`** removes the hook, when it is the script's own, the copy of the script
and the states folder, says "OK: the hook is removed.", and exits 0. With a hook that is
not its own it refuses as `install` does. With nothing installed it says the same line.
It tells the portal nothing, and the portal keeps the commits and the remotes it has.

**The hook**

- **It is a shell script.** Git runs it with a word, and with one line on its input for
  each pointer that one change of git moves: the old id, the new id and the name. One
  command of git can make several such changes: a push of two branches makes two.
- **It acts only when** the word is `committed` and at least one name starts with
  `refs/heads/` or `refs/remotes/`. So a step of a rebase, which moves `HEAD` alone,
  does nothing, and neither does a commit made on no branch, with `HEAD` detached. Its
  moves are those of its lines whose name starts so, as git gave them.
- **It adds its moves to the file of moves of git's command,** and starts nothing, no
  Python and no git, when the file is open, as "The moves of one command" says. That is
  what keeps a push of many branches quick.
- **Otherwise it starts `note`,** and hands it the id of the process that ran it, which
  is git's command. So the first time it acts in a command, it starts `note`.
- **It always exits 0 and writes nothing,** to either output: also when Python is
  missing, when the copy of the script is gone, when `note` fails and when the file of
  moves cannot be written.

**`note`**

- **It writes one noted state** into the states folder, then, when the hook gave it a
  command, the file of moves for that command, with no moves yet. It starts `send` apart from git's
  command, and returns without waiting for it. `send` gets no input and no output, and
  lives on when git's command ends.
- **It takes the time and reads the branches under one lock,** on the file `note-lock`
  of the states folder, held only for that. So the order of the files' names is the
  order in which the branches were read.
- **It marks that it is noting,** with a file `noting-{id}` in the states folder, its
  own process id: written before it takes the time, with the lock or after 2 seconds
  without it, and removed once the noted state is written. It is removed also when the noting fails.
- **It waits for that lock 2 seconds at most,** then notes without it. A `note` that was
  stopped while it held the lock would otherwise hang every other command of git.
- **A noted state is a file of JSON** with `tips`, each branch's full name and its tip;
  `head`, the full name of the branch that is checked out where the command ran, when
  one is; and `command`, the id of git's process, when the hook gave one. It holds no
  commits and no remotes. `send` makes the state's branches from `tips` and `head`, as
  the next bullets say, once it has added the command's moves.
- **The branches are** every name under `refs/heads/` and `refs/remotes/` that is not a
  pointer to another name. `refs/remotes/origin/HEAD` is such a pointer when git made
  it.
- **Their order:** the branch that `head` names, when one is and it is still among the
  tips; then the clone's other branches; then the remotes' branches. Each of the two groups
  is in the order of their full names, compared as plain text.
- **During a rebase no branch is checked out** when the hook runs. The rebased commits
  then get the first branch by name that has them, which is their own unless the rebase
  moved several branches.
- **A remote's branch is split** into `remote` and `name` at the longest name of
  `git remote`, as `send` reads it, that its name starts with, followed by `/`. With no
  such remote, it is split at the first `/`. Each branch has `name`, `remote` for a
  remote's branch, and `tip`.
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
     `command`, removes all of them but the last, adds the command's moves to that last
     one, as "The moves of one command" says, and sends it. So one command of git gives
     one state: a push of two branches is one push.
  3. It reads the remotes' addresses, as "The remotes it sends" says.
  4. It asks `GET /projects/{project}/repository` for the tips the portal has.
  5. It sends the state with its `remotes` and these `commits`: every commit reached
     from the state's tips and from none of the portal's tips that the clone has, a
     parent before its children. Each has its id, its parents, its whole message, its
     author's name and the committer's time with its offset.
  6. Answered 200, the noted state is removed.
  7. Answered 409, it sends the state once more, with every commit reached from the
     state's tips and the same `remotes`. Whatever the answer then, the noted state is
     removed.
  8. Answered anything else, the noted state is removed.
  9. Not answered at all, at step 4 or later: it is tried again, as "Trying again"
     says. With no try left, or when the call outlasted the limit, every noted state is
     removed, and `send` ends.
- **A call that takes more than 60 seconds in all,** from its start to the end of its
  answer, counts as not answered. A test sets another limit, in seconds, in
  `PORTAL_SCRIPT_TIMEOUT`.
- **Whatever else fails while a noted state is worked on,** such as a command of git, a
  tip the clone no longer has or a file that cannot be read: that noted state is
  removed, and `send` goes on with the next.
- **What git gives as text is read as UTF-8,** and what is not UTF-8 in it is replaced
  by the mark Unicode has for that. An author's name that is empty is sent as
  "(no name)", since the portal takes no empty one.
- **The calls go straight to the portal,** whatever proxy the machine has set.
- **What went wrong is one line** in the file `last-error` of the states folder: the
  time and what happened. It is written anew each time, at each try that does not reach
  the portal too, and removed when a state is answered 200.
- **It exits 0 and writes nothing else,** whatever happens.

**The moves of one command**

Git 2.53 runs the hook once for each branch that a push moves, each time with one line,
and once for a fetch, with a line for each branch. Tried on 2026-12-08 in a clone made
for it, with `git push origin 'refs/heads/b*:refs/heads/b*'` and `git fetch origin` on
100 branches. Whether an older git runs it for each branch of a fetch too was not
tried. The rules hold either way.

- **The file of moves** of a command is `moves-{id}` in the states folder, with git's
  process id. Its first line is the name of the noted state it belongs to. `note`
  writes it with that line alone, after the noted state, under another name first and
  renamed. Each move after it is one line, as git gave it: the old id, the new id and
  the full name, separated by single spaces.
- **The file is open** when, as the hook finds it, these all hold, looked at in this
  order:
  - no file `noting-{id}` is in the states folder;
  - the file is there and its first line can be read;
  - that line is the name of the newest noted state in the states folder, by name.
- **The order matters.** A `note` that read the branches before the hook's move has its
  `noting-{id}` there when the hook looks for one, or has written its noted state
  before the hook looks for the newest. Either way the file is closed.
- **So the hook adds a move only while no other state was noted after its command's,**
  and none is being noted. A state that another command notes while a push still moves
  branches closes the file: the push's next move starts `note` again, which reads every
  branch after that state. An older state never arrives after a newer one.
- **A state noted just after the hook found the file open** was read after the hook's
  move was made, since git makes the move before it runs the hook. So that state has the
  move too.
- **When the move cannot be added to the file,** the hook starts `note` in its place.
- **A new noted state of the same command** writes the file anew, with its own name.
  The moves added for the older state are then lost, and that state is sent without
  them. The newer one read them all.
- **`send` reads the file and removes it** at step 2, after waiting for the command's
  end, when the file's first line names the noted state that it sends. It adds the
  moves to that state, in the file's order:
  - a move whose new id is all zeros, or starts with `ref:`, takes its name out of the
    tips: the branch was deleted, or is now a pointer to another name;
  - any other move sets its name's tip to the new id, and adds the name when it is not
    among the tips.
- **A line that is not three parts separated by single spaces,** or whose name does not
  start with `refs/heads/` or `refs/remotes/`, is left out. So is a last line with no
  line break at its end: a hook may still be writing it.
- **With no file, or one that names another noted state, there are no moves.** A file
  that is there and cannot be read counts as whatever else fails, below: the noted
  state is removed.
- **A command that still runs after the 30 seconds of step 1** may move more branches
  after `send` has read its file. The hook then finds no file, or one that is not open,
  and starts `note` again. A move added between the reading and the removing is lost,
  and the next state brings it. That is accepted.
- **When the noted states are removed because the portal did not answer,** a command
  still running finds its file no longer open, and its next move starts `note` and a
  `send`, which tries the portal again.
- **A move git does not tell the hook of** is not in the state either. Renaming a branch
  with `git branch -m`, seen with git 2.53, tells it only that the old name was
  deleted. Before AP-82 a later run in the same command read every branch again; no
  command was found that moves a branch unseen after its first run. The next noted
  state reads every branch again.
- **A process id used again:** a command of git that gets the id of one whose noted
  state is still the newest and not sent adds its moves to that state, and the two are
  sent as one. A commit followed by a push could then be one state, with no push
  recorded. Ids are used again only after millions of processes here, so that is
  accepted.
- **A file of moves left behind** is removed by `send` before it ends, when its first
  line names no noted state in the states folder. A file `noting-{id}` whose process has
  ended is removed then too, or it would close every file of moves.
- **A noted state from an older copy of the script,** with `branches` in place of
  `tips`, is sent as it is, with no moves. Such a state can wait in the folder when
  `install` is run again while the portal is down.
- **`uninstall` removes these files** with the states folder.

**Trying again**

On 2026-12-06 a commit was pushed and the portal's service restarted right after, as a
session does at its end. The push's state reached the portal while it was down and was
dropped, and the Project page read "1 commit not pushed" for a commit that was pushed.
So a restart of the portal must lose nothing.

- **A call that does not reach the portal is tried again,** in `send` alone. It does
  not reach the portal when the connection is refused, or breaks before the whole
  answer has come. A call that takes longer than the limit is not tried again: step 9
  ends the sending at once, so a portal that hangs costs one limit and no more.
- **What is tried again is steps 3 to 8,** for the state that step 2 chose. Steps 1 and
  2 are not done again. That state's file stays in the states folder until one of
  steps 6 to 9 removes it.
- **It waits 2 seconds before the second try, 5 before the third and 15 before the
  fourth.** The count of tries is the count of waits plus one: four tries and 22
  seconds of waiting at most, for one state. A restart of the portal's service takes a
  few seconds.
- **The tries are counted for one state,** over all its calls: the reading of the
  portal's tips at step 4, the sending at step 5 and the second sending at step 7. A
  call that is answered does not start the count anew. So a portal that answers step 4
  and breaks the connection at step 5 each time is given up after the last try.
- **A call that is answered, with any status, is not tried again:** steps 6 to 8 hold.
- **The next state starts with its own first try.**
- **`send` reads the registration anew before each further try.** So when `install` gave
  the clone another address while `send` waited, the next try goes to that address.
- **`send` holds its lock while it waits.** A state noted meanwhile is sent after the
  one that waits, oldest first. A `send` run by hand still returns only when no noted
  state is left, so it can take the 22 seconds too.
- **Git's command is not slowed:** `send` runs apart from it.
- **A push that arrives on a later try** stands in the feed at the time the portal
  learned of it, as every push does.
- **A test sets other waits** in `PORTAL_SCRIPT_WAITS`: seconds, separated by commas,
  one for each further try. An empty value means no further try. The value is split at
  each comma, and each part must be a number that Python's `float` reads, finite and
  not below 0. One part that is not makes the whole value unreadable, and the waits
  above are used: `2,5,` and `2,x` are unreadable, and ` 2, 5` is read.
- **The tests run with no further try,** by an empty `PORTAL_SCRIPT_WAITS` among the
  settings every test's command of git and of the script gets. A test of trying again
  sets its own waits, and does not lean on a second's room: where it must act between
  two tries, the wait it sets leaves it 3 seconds or more, or the stand-in for the
  portal holds the answer until the test lets it go.

So a commit or a push made while the portal is down for longer than these tries is never
sent as a state of its own. The next state that is sent brings every commit the portal
lacks, and those that a remote's branch has by then arrive pushed, as "What counts as a
push" says.

**The remotes it sends**

- **`send` and `install` send `remotes` in every state:** one entry for each remote of
  the clone whose address is on GitHub, in the order of their names. Each entry has
  `name`, the remote's name, and `web`, its web address. With no such remote the list
  is empty.
- **The script reads a remote's address** with `git remote get-url` and the remote's
  name, as git prints it, without the line break at its end. A remote for which that
  command fails is left out.
- **A remote with no address in the clone's settings** does not make that command fail:
  git, seen with 2.53, prints the remote's name in place of an address. A name is not
  on GitHub, so the remote is left out all the same. Only a remote that has no address
  and is named like an address on GitHub would be sent, with the web address its name
  gives. That is accepted.
- **When git cannot list the remotes,** the noted state is removed, as whatever else
  fails, and `send` goes on with the next. No `remotes` is sent for it, so the portal's
  remotes stay as they are.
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
  before the script asks the portal where its branches stand. The two sendings of one
  try, the second with every commit after a 409, hold what was read at its start, also
  when a remote changes between the two.
- **An address that changes while no branch moves** is not noticed: `git remote add` and
  `git remote set-url` move no branch, so git runs no hook. The portal learns of it with
  the next state, or at once when `install` is run again.
- **A remote renamed between the noting and the sending of a state** is sent under its
  new name, while the state's branches still have the old one. Its commits have no link
  until the next state. That is accepted.
- **A clone with a copy of the script from before the link** sends no `remotes`, so its
  project has no remote and its commits have no link, until `install` is run again.
  [Running the portal](../running/running.md) says so.

**What it costs a command of git**

Measured on 2026-12-08 with git 2.53, each figure the middle one of 7 runs, against a
stand-in for the portal:

- **About 90 milliseconds once in each command that moves a branch:** the hook starts
  Python and `note`. A commit took 99 milliseconds with the hook and 13 without.
- **About 1.4 milliseconds for each further run of the hook,** which adds a line to a
  file. Git runs it twice for each branch a push moves, and spends 1.2 milliseconds on
  a run of a hook that does nothing.
- **A push of 100 branches** took 0.32 seconds with the hook and 0.05 without. With the
  hook before AP-82, which started Python at each run, it took 8.2 seconds.
- **In a clone with no registration, or a shallow one,** `note` writes no file of moves,
  so the hook starts Python for each branch, as before AP-82.

## When something goes wrong

- **The portal is not running.** The commit or the push goes through, never refused, and
  slowed only by the moment the script takes to note where the branches stand. The
  sending tries again, three more times in 22 seconds, so a restart of the portal loses
  nothing. Then it gives up without a word. The next time the script runs, it sends
  everything the portal lacks.
- **The script fails for any other reason.** Git's command is not touched by it either.
- **Two states close together,** such as a commit followed at once by a push. Each is
  noted when it happens and they are sent one after the other, so an older state never
  arrives after a newer one.
- **The portal refuses a state for a missing commit.** The script sends every commit
  that a branch has, once, and the portal keeps the ones it lacks. Refused again, the
  script gives up until it next runs.
- **The hook is gone,** or a clone was never set up. The portal cannot tell this from a
  repository with no new commits. The pages show what the last state said.

## Left out

- **Pull requests.** The scope has them as later.
- **The files a commit changed and its lines,** and commits on a slice's page. The scope
  has both as later.
- **Several clones of one repository.** The portal takes the states as coming from one
  clone. A second clone that sends states would move the branches back and forth.
  Worktrees of one clone share its branches and its hook, and count as that one clone.
- **Tags, and commits that no branch has** when they are made.
- **A clone that holds only the newest part of its history,** which git calls shallow.
  Its oldest commits have parents that the clone lacks, and the portal refuses them.
  `install` refuses such a clone, and `note` does nothing in it.
- **A push to an address,** in place of a remote that has a name. Git moves no branch
  the clone knows, so its commits read "not pushed" until a fetch from a named remote
  brings that branch.
- **A clone that keeps its hooks elsewhere,** with `core.hooksPath`. `install` refuses
  it.
- **When a commit was pushed,** on a work item's page. The feed has the push.
- **A repository whose ids have 64 characters,** which git calls SHA-256.
- **A link for a remote of another host than GitHub,** such as GitLab.
- **Commits in the briefing.** An agent reads them from git.

## What the human decided

**On 2026-12-05,** in six answers:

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

**Changed after the reviewer's check, and agreed with the whole design:** "not pushed"
asks for any branch of a remote, not for the branch's own remote, and the sum counts
each commit once. The human's answer in the scope was "for each branch, the commits that
its remote does not have yet, summed". The scope's row now says what this doc says.

**On 2026-12-06:** a commit's short id leads to the commit on GitHub. Until then "Left
out" named that link.

**On 2026-12-08:** on a work item's page, the commits no longer on a branch are folded
under one line, on a sample drawn from AP-58's page. Leaving out such a commit when a
commit on a branch has its message was the other choice: it would also hide a commit
that was truly lost and shared a message with another.

## In the code

- **The script** is `templates/repository-script.py`, and its tests are in
  `test/templates/`. They run the script in clones made for the test, against a portal
  that listens on a free port, and for the answers a real portal never gives, against a
  stand-in.
- **The record** has `commits`, with `takeState`, `getAll` and `getRepository`, in
  `src/record/`. A state with a commit missing throws `CommitMissingError`, which
  carries the id. Its tests are in `test/record/`.
- **The addresses** are in `src/api/`, with their tests in `test/api/`, and the pages'
  parts in `src/pages/`, with their tests in `test/pages/`.
- **A test pins what a page decides and says,** the class `muted` included. The colour
  of a mark gets none.

**Which work item built what**

| Work item | What it built |
| --- | --- |
| AP-63 | Commits and branches in the record, and the three addresses. |
| AP-64 | A push, a commit's work items and its session, and what the other answers gain. |
| AP-65 | The repository script and its hook. |
| AP-58 | The lines of the feed, the line of the Project page and the section of the Item page. |
| AP-90 | Trying again, when the portal is not reached. |
| AP-93 | The links of the work items' ids in a commit's line of the feed. |
| AP-92 | The fold of the commits no longer on a branch, on the Item page. |
| AP-94 | A commit's link to GitHub: the remotes, `web` and the link. |
| AP-138 | The check of a commit's link, shared with the link of a path in a text. |
| AP-82 | One start of Python for each command of git: the moves of one command. |
