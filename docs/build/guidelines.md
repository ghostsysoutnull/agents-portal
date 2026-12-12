# Build guidelines

Status: agreed on 2026-12-04.

What the lead does to get a work item built, checked and reviewed. It follows the
[build plan](plan.md). The work items are on the portal, in the project `AP`:
[progress](progress.md) says where to look.

This doc is for the lead only. The rules for writing code are not here: they are in the
developer's definition, which Claude Code loads for every developer.

A rule's history is not kept here. `git log -L` on a rule's lines shows each change to it,
and the commit names the work item, whose page on the portal says why. A change to this
doc adds no line that says when or why a rule changed.

## Agreed choices

| Question | Choice |
| --- | --- |
| When tests are written | First for the rules of the record. With the code for the REST and MCP layers. |
| Formatting and lint | Biome, as a development-only dependency. |
| Commits | One local commit for each work item, once its checks pass. |
| Who writes the code | A developer sub-agent, from a brief written by the lead, and the lead itself for a small change. On Sonnet by default; the lead may choose Opus, by the rule below. |
| Review and searches | A fresh reviewer sub-agent on Opus reviews each work item on the whole way before it is committed, and each slice at its end. Broad searches go to Claude Code's own Explore agent, on Haiku. |
| The check on a running portal | A tester sub-agent on Sonnet tries the work item on a second portal with real sessions. |

"The record" is the event log and the state worked out from it, in `src/record/`. Its
rules are the ones the design states, such as one claim at a time, and a session being
dead after 30 minutes of silence.

## Who does what

| Role | Agent | Defined in | What it does |
| --- | --- | --- | --- |
| Lead | The main session, on Fable | This doc and the `/lead` skill | Talks to the human. Writes each work item's brief. Writes the failing tests for the record's rules. Checks the findings, commits, runs `npm test` once before the push, and finishes the work item on the portal. |
| Developer | A sub-agent on Sonnet or Opus | `.claude/agents/developer.md` | Writes the code for one work item until the checks pass. |
| Reviewer | A fresh sub-agent on Opus | `.claude/agents/reviewer.md` | Reviews each work item on the whole way before it is committed, and a whole slice before the human sees it. Changes nothing. |
| Tester | A sub-agent on Sonnet | `.claude/agents/tester.md` | Tries a work item on a second portal with real Claude Code sessions, and reports what it saw. Changes nothing. |
| Operator | A sub-agent on Haiku | `.claude/agents/operator.md` | Ends a session: runs the tests, takes in and pushes commits, restarts the portal when that is due, and records the lead's handoff when all of it is clean. Edits no file and makes no commit of its own. |

In one folder, developers run one at a time, because the work items of a slice build on
each other. Sub-agents save cost here, not time. Sessions that build at the same time,
each in a folder of its own, follow "Several sessions at once" below.

Rules that a tool can enforce live in the tool's configuration, `tsconfig.json` and
Biome's, and nowhere else.

## The developer's model

The developer's definition names Sonnet. The lead starts a developer on Opus only in these
two cases:

- **The developer writes its own tests for the work item.** These are the REST and MCP
  layers, where no test of the lead's fixes the behaviour first.
- **Sonnet's first round came back wrong on the rules.** The next round goes to a new
  developer on Opus, with the same brief and the reason. A fault of style does not count.

The commit names the model that wrote the code, so that defects can later be compared by
model.

## At the start of a session

`/lead` opens the session on the portal and gives the briefing. It is the same skill in
every repository, so this build's own steps are here.

**A session starts in a fresh window.** The human types `/clear` before `/lead`, or opens
a new window of Claude Code. A window that held a session before carries it along. When
`/lead` runs in a window that already held a session, the lead says so in one line of its
first reply, and goes on.

1. **Run the tests** after the briefing: `npm test`, with nvm loaded. The machine table in
   the [build plan](plan.md) says why. When the briefing shows another live session,
   "Several sessions at once" below holds from here on.
2. **Compare.** Failing tests that the last handoff calls passing, or changes that were
   not committed, mean the session before ended badly. Say so before anything else.
3. **Wait for the human's go-ahead** before changing anything.
4. **Read a design doc only when the work item at hand needs it.** `CLAUDE.md` is the
   index.

## At the end of a session

`/handoff` records the handoff on the portal and ends the session. In this build the
lead does two steps itself, and the operator, a sub-agent on Haiku, does the rest:

1. **Update the docs table** in `CLAUDE.md` if a doc was added, moved or removed.
2. **Commit locally** what is finished and not yet committed, under its work item's id.
   What stays uncommitted goes into "left".
3. **Start the operator, in place of the `handoff` call,** with the session's number,
   the number of the session whose handoff the briefing showed, and the handoff as the
   skill shapes it: `done`, `left`, `learned`, and `itemsDone` and `itemsLeft` when
   there are any. The lead runs no test and no git command of its own here. The
   operator:
   - runs the tests;
   - takes in what other sessions pushed, and pushes what is committed, as "Committing
     and pushing" below says;
   - brings the portal to the pushed code, with `bash tools/portal-service.sh update`
     from the session's own folder and a time limit of 5 minutes: "Restarting the
     portal" below has the rules, and [Running the portal](../running/running.md) the
     commands;
   - reads the handoffs of other sessions, as "Handing off" below says;
   - when all of that is clean, makes the `handoff` call with the lead's words,
     unchanged, and sets the tab's title.

   [Its definition](../../.claude/agents/operator.md) has its steps and says when a
   check is clean.
4. **When the operator made no call,** its report names the check that is not clean.
   The lead does what the entry below says for it, then makes the `handoff` call itself,
   as the skill's steps 4 to 6 say. It does not start the operator again.
   - Changes that are not committed, a conflict in the rebase, tests that fail or were
     cancelled: into "left", as they are.
   - Commits that are not pushed: the lead pushes them when the tests passed and nothing
     waits to be taken in, as "Committing and pushing" below says. Otherwise into "left".
   - A restart that failed: into "left", with what it printed.
   - A service that does not run: the portal runs in the human's terminal, or not at
     all. When this session's commits changed `src/`, "left" says that a portal in a
     terminal still runs the older code. When no portal answers, the lead tells the
     human: no handoff can be recorded.
   - A handoff of another session: its entries that still hold go into this session's
     "left" and "learned", as "Handing off" below says.
   - A number for the briefing's handoff that the portal does not list: the lead reads
     the newer handoffs itself, with the command of "Handing off" and the right number.

With the operator a handoff takes 3 requests of the lead when every check is clean: the
start, one line while it runs, and the word to the human. A sub-agent runs in the
background, which is why the operator makes the call: a report that the lead waits for
before its own call costs a fourth request.

After the handoff is recorded, the lead's last reply ends with one line: type `/clear`
before the next `/lead`. It is the reply after the operator's report, never the line the
lead writes while the operator runs: a human who clears then loses the report.

## Several sessions at once

Any number of sessions can build at the same time when each has a folder of its own. In
one folder they cannot: the half-built work of one breaks the tests of the other.

The portal allows it already. Several sessions can be live on a project, each sees what
the others hold, and a claim on a work item that another session holds is refused. These
rules are what the build adds. Where they differ from another part of this doc, they
hold.

**The folders**

- **The main folder** is the clone. A session builds in it as in any other folder, on
  the branch `main`.
- **The service's folder,** `agents-portal-service`, holds the code the portal runs, and
  only ever pushed code. No session is started in it, and no session changes a file
  there. The record is in no folder of code:
  [Running the portal](../running/running.md), "The service's folder" and "Where the
  record is".
- **Every other folder** is a git worktree beside it, named after it and after a name the
  human chooses: `agents-portal-<name>`, on the branch `<name>`, which follows `main` of
  `origin`. The worktree script makes it, the one every project on the portal has:
  [worktrees](../design/worktrees.md). `bash tools/portal-service.sh update` installs
  its copy in the clone. From any folder of the clone it is run as
  `python3 "$(git rev-parse --git-common-dir)/agents-portal-worktrees/worktree.py"`,
  written `worktree.py` below.
- **The human runs `worktree.py make <name>` once, and `worktree.py bring-up-to-date
  <name>` before each later session in that folder,** then starts Claude Code there.
  Both run this build's own steps, `.agents-portal/worktree-steps.sh`, which install
  the dependencies when their list changed. A folder with changes that are not
  committed is not brought up to date, and the script says so.
- **One session in each folder, and as many folders as the human wants.** Each further
  session has a folder under a name of its own.
- **The human removes a folder that is no longer needed** with `worktree.py remove
  <name>`. The script refuses a folder that holds work that is not committed or not
  pushed.
- **The script sees a live session at work in a folder:** it asks the portal, and
  refuses to bring that folder up to date or to remove it while the session is live.
  When the portal does not answer, the script says that a session at work there is not
  seen, and goes on.
- **A session changes no file in another session's folder,** and runs no command there.
- **No session uses `git stash`.** All the folders share one stash, so one session could
  take out what another put in.

**Choosing work**

- **The human says which session builds what.** With no word on it, a session claims
  nothing, a work item it would create included: it asks, and names the work item it
  would take and what the human gets from it. A go-ahead on a scope or a design is no
  word to build it. In this build a retrospective that is due is told to the human and starts only at
  the human's word, whatever `/lead` says of it.
- **Before a claim, the session reads what the others hold,** in its briefing or on the
  Activity page. When its work item and one of theirs would change the same file under
  `src/` or `test/`, it tells the human, who chooses other work for it.
- **A file that several sessions must change,** such as the table in `CLAUDE.md` or this
  doc, is not a reason to wait. It is settled when the commits meet, as below.

**Taking in the other sessions' commits**

- **Before each claim, when nothing in the folder is uncommitted:** `git fetch origin`,
  then `git rebase origin/main`. It is after the human's go-ahead, so the start of a
  session stays as it is, and the work begins on what the other sessions pushed.
- **At the start of a session, with changes that are not committed, nothing is taken
  in.** They are settled first: they are what a session that ended badly left.

**Committing and pushing**

In every folder, once the work item's checks pass:

1. **Commit,** as "Commits" below says. The work is then safe in a commit, whatever the
   next steps meet.
2. **Take in what another session pushed since:** `git fetch origin`, then
   `git log --oneline HEAD..origin/main`. When it lists a commit: `git rebase origin/main`.
3. **Run `npm test`, on the commit as it is now.** It is the lead's one run for the work
   item: the developer's report is not proof, and this run checks this session's commit
   and the others' together. The lead reads the output cut down to the counts and the
   failures. A push whose commits change only docs takes no run.
4. **Push:** `git push origin HEAD:main`. It is the same command in every folder.
5. **A push that is refused** means another session pushed in between. Go back to
   step 2. With many sessions that can happen more than once for one work item.
6. **Bring the portal to the push:** `bash tools/portal-service.sh update`, with a time
   limit of 5 minutes. It restarts the portal only when the push changed something the
   portal runs. "Restarting the portal" below has the rules.

- **A conflict in the rebase is settled by the session that meets it,** so that what
  each side changed is kept, then `git rebase --continue`. When it cannot tell what the
  other change meant, it undoes the rebase with `git rebase --abort`, which leaves its
  commit as it was, and asks the human.
- **Tests that fail in that run** are fixed in the same commit, with
  `git commit --amend`, before the push. A work item still has one commit.
- **A rebase writes the commit anew.** The portal keeps the one from before, as "no
  longer on a branch". That is expected. Taking in the others' commits before each claim
  keeps it rare.

**Restarting the portal**

The service runs the code of a folder of its own, which only ever holds pushed code.
[Running the portal](../running/running.md), "The service's folder", has the rules.

- **Any session brings the portal to the pushed code,** from its own folder, with
  `bash tools/portal-service.sh update`, right after each push. The command itself
  leaves the portal running when the push changed nothing the portal runs. The session
  asks no other session, and not the human.
- **An `update` that is refused because another one runs** is run again.
- **When `update` ends with `FAILED` and says that the commit did not start,** the
  pushed code is at fault. The line says whether the portal answers again on the older
  code or is down. The session tells the human at once, and puts its commit right
  before any other work: the next `update` brings the mended push to the portal, also
  when it is down. Any other `FAILED` names its own way out.
- **A call to the portal that fails while another session restarts it** is made again
  after 10 seconds. A restart takes a few seconds, and each call stands alone. Only when
  it fails again is the portal down, and the human is told.
- **Never start the real portal on code that is not pushed.** The scripts and the
  portal itself refuse the real record outside the service's folder.

**The tester**

A tester starts its second portal on a free port that it chooses itself, from the code
of its own session's folder. So the testers of several sessions can run at the same
time.

**Handing off**

A session that starts is shown only the last handoff. Until AP-70, handoffs of sessions
that worked at the same time are all shown, is built:

- **Before a handoff is recorded, every handoff newer than the one the session was
  shown at its start is read,** with the command below. The operator runs it, as "At the
  end of a session" above says, and when it prints anything the operator makes no
  `handoff` call and gives the lead what it printed. `SHOWN` is the number of the
  session whose handoff the briefing showed. For each newer handoff the command prints
  the session and the time, then its "left" and its "learned". It prints nothing when no
  session handed off in between, and one line that says so when the portal lists no
  handoff of that session.
- **This session's "left" and "learned" take over each entry of them that still holds,**
  and name the session it comes from.
- **The newest alone is not enough.** Two sessions that hand off minutes apart do not
  see each other's handoff, so the newer of the two lacks what the older one says.
- **What is still lost:** a session that starts is shown only the newest handoff. When
  two sessions handed off without seeing each other, and no session was live to take
  both over, the older of the two reaches no session until AP-70 is built.

```bash
SHOWN=17
curl -s http://127.0.0.1:4270/api/projects/AP/handoffs | python3 -c "
import json, sys
newer = []
for handoff in json.load(sys.stdin)['handoffs']:
    if handoff['session'] == int(sys.argv[1]):
        break
    newer.append(handoff)
else:
    sys.exit('No handoff of session ' + sys.argv[1] + ' is listed: the number is wrong.')
for handoff in newer:
    print('session', handoff['session'], 'at', handoff['at'])
    print('Left:', handoff['left'], 'Learned:', handoff['learned'], sep='\n')" "$SHOWN"
```

## Talking to the human

- **The answer comes first, in one plain sentence:** "No. It is not done." Then what is
  so, in a few lines.
- **The lead decides what it can decide.** A question goes to the human only for what is
  the human's: what to build, in which order, and what a page should show. A step that
  every option contains is done, not asked about.
- **A small fault is settled by the lead and told in one line,** once, when it is fixed.
  It gets no question, and no place in three replies.
- **What the human asked for and can see comes first.** A page's look asked for today is
  built before a part of the record planned yesterday. Work for something the human
  asked to see is cut so that its first work item ends in that thing on a page, with only
  as much of the record and the API under it as the page needs. The rest, such as other
  answers, the setup guide and this machine's settings, follows in later work items. The
  lead gives the human the address of a second portal with the page as soon as it
  answers, before the checks are through.
- **Work that leaves the order of the slices is said to do so,** before it starts, with
  what it pushes back.
- **Where the work stands is said in the words of the Project page:** the slice, its
  work items, and which of them are done.
- **When the human asks for a thing now,** the lead gives what works now, says what it
  is not, and files the lasting form as a work item.
- **What the human agreed is not shown or asked again.** After a go-ahead on a sample,
  the lead builds it and speaks of it once more: when it is live, with where to find
  it. It offers no second look before the commit, and no file to open in place of the
  real page. What the human asked for or agreed on a sample also stays through later
  changes: a change that would leave out or undo any of it names that to the human and
  asks, before it is built.
- **Before agents start on a work item, the lead says once how many steps it has** and
  that each takes minutes, so that the human does not have to ask how it is going.
- **A question comes last in the reply, and stands on its own.** The human may read
  nothing else. A message holds three questions at most, each short, and each option is
  one short line that says what is done. No option names a work item by its id alone,
  or a thing by its place, such as "the two things".

## How one work item is built

**The lead chooses the lightest way that covers what the change can break,** and says
which in one line when it claims. The human can name another.

- **A small change** is a few lines in one or two files, with no new event, address,
  tool or column. The lead makes it itself, runs the tests of the files it changed, and
  commits and pushes as "Committing and pushing" says. It takes no sample, developer,
  reviewer or tester, and its commit ends with `Developer: none, the lead`.
- **A change of look only** takes the steps under that heading below.
- **Anything else** takes the whole way, the steps here.

1. **The lead claims the work item** on the portal, then reads the design doc it needs.
2. **For a work item in `src/record/`, the lead writes the failing tests first.** They
   follow the "Tests" rules in the developer's definition.
3. **A fresh reviewer checks the rules the lead settled alone,** after the lead has gone
   through "The lead's own check" below. The reviewer checks them before the tests are
   final and before any code. The lead writes them into the design doc and gives the
   reviewer that block, the design docs and the code that reads the same events. The
   reviewer reports faults by the bar in its definition, "The check of the rules", and
   the rest as open details, which go into the brief and are not recorded as findings.
   The block says what the thing does and the cases that are not plain; it holds no list of
   tests, except the lead's failing tests for `src/record/`. The developer writes the
   other tests, as its definition says.
4. **The lead writes the brief** and starts one developer.
5. **The developer writes the code** until `npm test` passes, then reports.
6. **The lead does not run `npm test` here.** The developer ran it and reports its
   counts, and the reviewer runs it too. The lead runs it once for each work item, on
   the commit as it will be pushed: "Committing and pushing" above, step 3.
7. **A fresh reviewer reads the whole diff,** not the lead. The lead gives it the work
   item, the design docs and no opinion of the code, and checks each finding before
   acting on it.
8. **A tester tries the work item on a second portal,** when its "done" can be seen on a
   running portal. The lead says what should be seen. The tester starts together with
   the reviewer of step 7, on the same code, and not after it.
9. **What is wrong goes back to the same developer,** with the reason. The lead fixes
   only what takes a few lines.
10. **The lead commits, pushes, then calls `finish`** on the work item, only when it is
    done and checked.

**In a design doc that is rewritten, a work item's rules are written where the thing is
said,** in place of the older line. The lead adds no block of its own for the work item
and no "Since AP-n" mark. The reviewer of step 3 reads the lines that changed, with
`git diff`, in place of a block. The doc's table "Which work item built what" gains the
work item's row. A doc is rewritten when its status line says so: so far
[commits and pushes](../design/commits-and-pushes.md).

**A work item that changes what a help page says changes the help doc in the same
commit.** The help docs are in `docs/help/`, and [help pages](../design/help-pages.md),
"What each page holds", says what each is about.

**Findings are recorded when they are found,** at steps 3, 7 and 8 alike, and when the
human reports one. The lead checks each report, then records it with `finding` before
anything goes back to be fixed: a fault with who found it and whose work it counts
against, a report that does not hold as rejected, and a remark that is true and belongs to
later work as for later, with the work item it concerns. The time of the record is where
rework is counted from. [Review findings](../design/review-findings.md) has the rules.

The lead's context is for the briefs, the decisions and the human.

**What the lead keeps out of its own context:** whole diffs, whole answers of the API,
and whole batches of reports. It asks an agent or a command for the figures that matter.

**The closing note of a work item** has the shape of [the texts](../design/texts.md),
"A closing note". This build asks for more under two of its labels:

- **`Checked:`** has these entries, in this order, each one sentence that starts with
  its subject:
  - `- Design check:` when there was one before the code, with how many gaps were real;
  - `- Developer:` its model, and how many times the work went back to it;
  - `- Tests:` the count of `npm test`;
  - `- Reviewer:` how many faults it found that were real;
  - `- Tester:` what was seen, with the two or three figures that matter.
- **`More:`** has the commit.

An entry stays one sentence. The tester's other figures are not kept in the note.

The faults themselves are not listed in the note: they are findings on the work item.

## A change of look only

**A change of look only** is one where a page shows what it showed before, from the same
answer of the API, and nothing under `src/record/`, `src/api/` or `src/mcp/` changes. A
change that shows something new, or needs something new from the answer, goes the whole
way.

For a change of look only, these steps stand in place of "How one work item is built":

1. **The lead claims the work item and draws a sample:** one file that the human opens in
   a browser, drawn from the data of a real work item.
2. **The human agrees the sample,** or says what to change in it.
3. **The lead writes into the design only what the sample cannot show:** which thing is
   shown where, such as which note is the closing note, what an empty case reads, and
   words that must be exact. Spacing, sizes and colours are not written as rules. They
   are in the sample, and then in the code.
4. **One developer builds it** from the sample and those rules, and writes its tests. A
   test pins what the page decides and says. A style gets no test.
5. **The lead does not run `npm test` here,** as in step 6 of the whole way.
6. **A fresh reviewer reads the whole diff once,** against real answers of the portal.
   What it finds and is real is recorded and fixed. There is no second read.
7. **The human tests it before any push.** The lead starts a second portal with the built
   look on a copy of the real record, as [running](../running/running.md) says, and gives
   the human its address as soon as it answers. It takes no pictures of it first: the
   human is the one who looks. Each change the human asks for goes on the second portal,
   for the human to test again.
8. **Once the human says it is good, the lead commits, pushes and calls `finish`.** The
   choice of a look and the word to push are taken only from what the human types at
   the terminal: a tap on Telegram may have been meant for another session's question.

**Left out, against the whole way:** the check of the lead's rules before any code, the
tester, and a test for each rule of style.

**The lead looks at a page before it calls it done.** `bash tools/page-picture.sh
<address> <file.png> [width]` takes a picture of a whole page with a browser that has no
window, and the lead reads the picture: words that overlap, a table wider than the page, a
chart of the wrong size. It does so for each page that shows something new and for each
change of look, on the page of the running portal after the restart, or of a second portal
before it. A look that waits for the human's test, as step 7 of "A change of look only"
has it, goes to the human first. The first run fetches the browser, about 130 MB, into
`~/.cache`, outside the repository.

## The fast track

The human wants a fast track for changes, and to test before anything goes further.

For a change on the fast track, these steps stand in place of "How one work item is
built":

1. **The lead claims the work item and makes the change** in its folder, itself or with
   one developer. It runs only the tests of the files it changed.
2. **The human tests it** in that folder and says it is right, or what to change. Nothing
   is committed until then.
3. **Then the whole way's checks:** a fresh reviewer reads the whole diff, the lead runs
   `npm test`, and what is found and real is recorded and fixed. A fix the human could
   see goes back to step 2.
4. **The lead commits, pushes and calls `finish`,** as "Committing and pushing" says.

**A change goes on the fast track when the human says so.**

**No test loads the whole machine.** Loading it slows every other session's work and
tests. A timing fault is shown by reading the test's limits, not by loading the machine.

## The lead's own check

The lead goes through this list before it hands its rules to the reviewer, and the texts
list below before it hands its texts. Each line names a risk that built something wrong
or could not be built. A session adds no line here; a retrospective changes the list.

**Rules, before step 3 above:**

- **Each fact about the portal that a rule leans on is read in its code or tried on a
  record, and the block says where.** A state the portal can reach, what it takes in,
  what it writes for no data, how a tool is called and what it refuses, what a page
  shows today and what the portal logs. "As today" is such a fact. A question that waits
  does not stand in place of "held for" in a lane's head, every event of a session but
  one is a sign of life, the door logs every answered write, and no time on a page counts
  on between two updates.
- **Two rules that meet are run through by hand:** the new rule with each older rule on
  the same thing, in each order.
- **Every reader is named, in or out.** The lead searches the code for each place that
  reads the same list or count, and the block says whether the changed thing is in it.
- **What another service, git, systemd or Node does is tried on this machine,** before it
  is written in a rule or in a section of a scope or a design, git in a scratch
  repository, and the command it was tried with is named beside the sentence: its docs
  alone are not enough. Changed on 2026-12-08 by retrospective 13, AP-236: the scope and
  the design of worktrees said git removes nothing, writes nothing and runs nothing
  that it does, untried.
- **What comes from outside the portal has its cases named.** A pattern for a text says
  which characters each part may hold, and is tried on what must not pass. A folder, a
  clone, a branch or a worktree that a rule reads or changes has each state it can be
  in, with what the rule does there: gone, the one the command runs in, a name with a
  space, a clone with no remote, a remote never fetched or no main branch named, and a
  worktree that git calls prunable or locked, or that holds a submodule. Widened on
  2026-12-09 by retrospective 14, AP-249: the rules of the worktree script left open a
  folder that is gone, a clone with no main branch and a worktree removed from inside
  its own folder.
- **A rule that waits or tries again says what ends it,** and how long it can hold a lock
  or a human at most.
- **A time that a rule names says which clock gives it,** at which moment, and how it is
  rounded.
- **Each step that a rule takes has its other outcomes:** a file that cannot be opened
  or written, a command that fails, and a run that stops part way. The block says what
  is left after each, and what the next run does with it.
- **The rule says what an answer may cost,** how often it reads the record, and the lead
  measures it on a copy of the real record before the commit.
- **Who may do it, and two at once:** a done work item, one that another session holds,
  and a session that is unknown, has ended or was taken for dead. Then two runs of the
  same change at once, from two sessions or from the page and the terminal: what each
  one sees, and what a page loaded during a run shows. Widened on 2026-12-08 by
  retrospective 13, AP-236: on the worktrees' design a run from the terminal and one
  from the page could make the same worktree at once, and on AP-82 a state noted during
  a push moved the pushed branches back.
- **Every doc that states the changed thing changes with it,** older blocks of the same
  doc included: the lead searches the docs for each address, key, count and section the
  block names.
- **A page's block is held against "Rules for every page"** in
  [the pages](../design/pages.md), after a real answer is read on the running portal.
- **What the human chose is not added to in silence.** A column or a row that the choice
  did not name is said in the block, with the reason.

**Texts, before a reviewer reads them with no file open:**

- **Every word is one the pages show,** or is explained where it stands. No word of the
  code, such as "detail", "totals" or "address", and no word of the agents' side, such
  as "briefing" or "takes the lead".
- **One thing has one name** through a text. Not "findings", "faults" and "what was found
  wrong" for the same thing.
- **Nothing is named by its place.** Not "the next work item" or "these four": its id and
  what it is.
- **No number of another list.** "Slice 2" of the build plan is another slice on the
  portal.
- **Each id is followed by what it is,** one phrase for each id.
- **A list entry is one sentence.**
- **`You get:` says what the human gets and how things are today.** For a work item that
  shows the human nothing by itself, it says so.
- **Nothing is promised that a later work item delivers,** and nothing contradicts the
  work items beside it.
- **`More:` holds only what an agent needs.**
- **Each thing a slice promises is one a human can see on the running portal.** Not a
  step of the work, and not what only an agent gets, such as the briefing or a search.
- **Each thing promised can be checked as written:** it says which, where and how many.
  Not "correctly", "as such", "each thing" or "three short lists".
- **The title fits what the text holds now,** after work items moved in or out of it.
- **Each goal of an epic can be checked as written too.** Not "stays fast", "the pages
  show" or "their count falls": how fast against what, which pages, falls against what.
- **Every work item of an epic or a slice is covered by one of its goals** or of the
  things it promises. One that is not is in the wrong place, or a goal is missing.
- **Nothing says more than is true.** "Each", "every", "only" and "all" are checked
  against the work items the text is about.

**Whether it works is read from the record, by a retrospective.** The skill
`/retrospective` sorts the faults into kinds, judges the changes made before by their
figures, and changes the agents' rules, these two lists among them. `finish` and the
briefing say when one is due. The lead does not count its faults by hand at the end of a
session. [The retrospective](../design/retrospective.md) has the rules.

**A reviewer's remark that is true and belongs to later work is not a rejected finding.**
Rejected means the reviewer was wrong. The portal has an outcome of its own for such a
remark: it is recorded with `finding` and `forLater`, the id of the work item it concerns,
and the portal adds it to that work item as a note. A remark about work that no work item
holds yet gets its work item first. A finding for later that is rejected or withdrawn
afterwards keeps its note: the lead adds a note there that says so.

## How a work item is written

The human reads the work items on the portal, without the repository open.

[The texts](../design/texts.md) has the shape of every text an agent writes on the
portal: the title, the description, the note, the closing note, the finding and the
handoff. The `/lead` and `/handoff` skills carry the same shapes. What holds for this
build beyond them:

- **The shapes hold however the work item is made:** with `claim`, with `defect`, or
  through REST.
- **A work item that falls short is rewritten,** not left: `manage` with the action
  `edit` changes its title, description or kind. Done work items keep the words they had.
- **The id a work item has in the build plan,** such as `S4-01`, goes under `More:`.

## The brief

A developer knows its own rules already. The brief adds only what changes from one work
item to the next:

- the work item's id and what "done" means for it;
- the design docs to read, by path;
- the files it may change;
- the tests the lead wrote for it, if any;
- the open details from the check of the rules, for the developer to settle and report.

## Commits

- One local commit for each work item, once `npm test` passes.
- The message starts with the work item's id, for example `AP-12: notes on work items`.
  The work items of slice 1 had ids of the tracker, such as `S1-03`.
- The message ends with a line naming the developer's model, for example
  `Developer: sonnet`.
- Only the lead commits.
- **The lead pushes after each work item's commit,** to `origin`, on `main`, with
  `git push origin HEAD:main`: "Several sessions at once" above has the steps. Only
  committed work is pushed, and a work item is committed only once its checks pass.

## Review

Each work item on the whole way is reviewed before it is committed, as step 7 above says. Then each slice
ends with a work item that checks it as a whole, before the human sees it.

- **When a slice reads "to be checked",** the lead tells the human, and at the human's
  word claims a new task for it, with the title "The slice <its name> is checked as a
  whole". It is not placed in the slice, so the slice still reads "to be checked" while
  it is done.
- **One session checks a slice.** Before it claims, the lead searches for the task with
  `look_up`. A task that is held by another session, or done, means other work: until a
  slice can be closed, a done task is how a slice reads as checked.

The task's steps:

1. **The review.** The lead starts a fresh reviewer with the slice's commits and the
   design docs. It does not pass its own opinion of the code.
2. **The run on the real record.** The lead starts a tester with the entries of the
   slice's `Done when:`, what it expects to see for each, and the commits. The tester
   runs them on a copy of the real record, with the real clock, as "A slice on the real
   record" in `.claude/agents/tester.md` says.
3. **The lead checks each finding** of both before acting on it.
4. **A fault in a done work item is a defect.** It is filed on the portal with `defect`,
   or claimed as a new work item of kind defect when it is fixed at once. Its cause, the
   work item that introduced the fault, is named at its finish. It is fixed before the
   slice is shown, and the task is claimed again after it.
5. **The slice is closed,** as "Checking and closing a slice" in
   [epics and slices](../design/epics-and-slices.md) says, with what the tester saw for
   each entry. Then the task is finished. Until a slice can be closed, the task's
   closing note holds what was seen for each entry, and the slice stays "to be checked".
   Closing a slice comes with the portal's slice "You see an agent check a slice, close it
   and say what it saw", whose other work items are not created yet.
