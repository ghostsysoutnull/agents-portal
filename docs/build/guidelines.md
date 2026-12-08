# Build guidelines

Status: agreed on 2026-12-04. Who reviews and who checks was changed on 2026-12-05, and
the check of the lead's own rules and the shape of a closing note were added. How a work
item is written was added on 2026-12-05, with AP-41, and the shape of every text with
AP-46. Two sessions at once was added on 2026-12-05, with AP-72, and became several
sessions at once on 2026-12-06, with AP-100. The lighter way for a change of look was
added on 2026-12-05, with AP-75, after AP-73.

What the lead does to get a work item built, checked and reviewed. It follows the
[build plan](plan.md). The work items are on the portal, in the project `AP`:
[progress](progress.md) says where to look.

This doc is for the lead only. The rules for writing code are not here: they are in the
developer's definition, which Claude Code loads for every developer.

## Agreed choices

| Question | Choice |
| --- | --- |
| When tests are written | First for the rules of the record. With the code for the REST and MCP layers. |
| Formatting and lint | Biome, as a development-only dependency. |
| Commits | One local commit for each work item, once its checks pass. |
| Who writes the code | A developer sub-agent, from a brief written by the lead. On Sonnet by default; the lead may choose Opus, by the rule below. |
| Review and searches | A fresh reviewer sub-agent on Opus reviews each work item before it is committed, and each slice at its end. Broad searches go to Claude Code's own Explore agent, on Haiku. |
| The check on a running portal | A tester sub-agent on Sonnet tries the work item on a second portal with real sessions. |

"The record" is the event log and the state worked out from it, in `src/record/`. Its
rules are the ones the design states, such as one claim at a time, and a session being
dead after 30 minutes of silence.

## Who does what

| Role | Agent | Defined in | What it does |
| --- | --- | --- | --- |
| Lead | The main session, on Fable | This doc and the `/lead` skill | Talks to the human. Writes each work item's brief. Writes the failing tests for the record's rules. Checks the findings, commits, runs `npm test` once before the push, and finishes the work item on the portal. |
| Developer | A sub-agent on Sonnet or Opus | `.claude/agents/developer.md` | Writes the code for one work item until the checks pass. |
| Reviewer | A fresh sub-agent on Opus | `.claude/agents/reviewer.md` | Reviews each work item before it is committed, and a whole slice before the human sees it. Changes nothing. |
| Tester | A sub-agent on Sonnet | `.claude/agents/tester.md` | Tries a work item on a second portal with real Claude Code sessions, and reports what it saw. Changes nothing. |
| Operator | A sub-agent on Haiku | `.claude/agents/operator.md` | Ends a session: runs the tests, takes in and pushes commits, restarts the portal when that is due, and records the lead's handoff when all of it is clean. Edits no file and makes no commit of its own. |

In one folder, developers run one at a time, because the work items of a slice build on
each other. Sub-agents save cost here, not time. Sessions that build at the same time,
each in a folder of its own, follow "Several sessions at once" below.

Rules that a tool can enforce live in the tool's configuration, `tsconfig.json` and
Biome's, and nowhere else.

## The developer's model

Agreed on 2026-12-04. The developer's definition names Sonnet. The lead starts a developer
on Opus only in these two cases:

- **The developer writes its own tests for the work item.** These are the REST and MCP
  layers, where no test of the lead's fixes the behaviour first.
- **Sonnet's first round came back wrong on the rules.** The next round goes to a new
  developer on Opus, with the same brief and the reason. A fault of style does not count.

The commit names the model that wrote the code, so that defects can later be compared by
model.

## At the start of a session

`/lead` opens the session on the portal and gives the briefing. It is the same skill in
every repository, so this build's own steps are here. Added on 2026-12-05, when the
portal's skills replaced the ones that worked on files.

**A session starts in a fresh window.** The human types `/clear` before `/lead`, or opens
a new window of Claude Code. A window that held a session before carries it along: on
2026-12-06 session 14 started in the window of session 11, and about a third of the
context used at its start was the day before. When `/lead` runs in a window that already
held a session, the lead says so in one line of its first reply, and goes on. Added on
2026-12-06, with AP-88, at the human's word.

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
     commands. Changed on 2026-12-08, with AP-183: until then only a session in the
     main folder restarted the portal;
   - reads the handoffs of other sessions, as "Handing off" below says;
   - when all of that is clean, makes the `handoff` call with the lead's words,
     unchanged, and sets the tab's title.

   [Its definition](../../.claude/agents/operator.md) has its steps and says when a
   check is clean.
4. **When the operator made no call,** its report names the check that is not clean.
   The lead does what the entry below says for it, then makes the `handoff` call itself,
   as the skill's steps 3 to 5 say. It does not start the operator again.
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

Changed on 2026-12-08, with AP-190, at the human's word. Until then the lead ran the
tests, the push and the restart itself and made the call: on 18 handoffs that took 3 to
9 requests of the lead, each reading its whole context again. With the operator it takes
3 when every check is clean: the start, one line while it runs, and the word to the
human. A sub-agent runs in the background, which is why the operator makes the call: a
report that the lead waits for before its own call costs a fourth request.

After the handoff is recorded, the lead's last reply ends with one line: type `/clear`
before the next `/lead`. Added on 2026-12-06, with AP-88. It is the reply after the
operator's report, never the line the lead writes while the operator runs: a human who
clears then loses the report.

## Several sessions at once

Added on 2026-12-05, with AP-72, at the human's word, for two sessions. Widened on
2026-12-06, with AP-100, at the human's word, to any number of them: nothing in the script
or in the portal held the count at two, only the words of this section did.

Any number of sessions can build at the same time when each has a folder of its own. In
one folder they cannot: in session 10 two developers worked in one, and the half-built
work of one broke the tests of the other.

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
  record is". Changed on 2026-12-08, with AP-183: until then the service ran the code
  of the main folder, and the record was in its `data/`.
- **Every other folder** is a git worktree beside it, named after it and after a name the
  human chooses: `agents-portal-<name>`, on the branch `<name>`, which follows `main` of
  `origin`. With no name given, the name is `second`.
- **The human runs `bash tools/worktree.sh ready <name>` before each session in such a
  folder,** then starts Claude Code there. It makes the folder, or brings it up to date,
  and installs its dependencies. A folder with changes that are not committed is left
  as it is, and the script says so.
- **One session in each folder, and as many folders as the human wants.** Each further
  session has a folder under a name of its own.
- **The human removes a folder that is no longer needed,** once no session is at work
  in it, with `bash tools/worktree.sh remove <name>`. The script refuses a folder that
  holds work that is not committed or not pushed. It does not see a session at work
  there.
- **A session changes no file in another session's folder,** and runs no command there.
- **No session uses `git stash`.** All the folders share one stash, so one session could
  take out what another put in.

**Choosing work**

- **The human says which session builds what.** With no word on it, a session claims
  nothing, a work item it would create included: it asks, and names the work item it
  would take and what the human gets from it. A go-ahead on a scope or a design is no
  word to build it. A retrospective that is due starts as `/lead` says. Changed on
  2026-12-08 by retrospective 8, AP-189, from a line that let a session take work from
  a slice that no other session builds in: on AP-186, the timeline's slice checked as a
  whole, and on AP-188, the tab's title checked with a real session, the human stopped
  a lead that had claimed or built without being told.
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
   failures.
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
Changed on 2026-12-08, with AP-183: until then the service ran the code of the main
folder, only a session there restarted it, and every other session asked that one with a
message. On 2026-12-07 the human was told to wait an hour to see the timeline.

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
  Changed on 2026-12-06, with AP-100: until then only the newest was read, which held
  for two sessions and not for more.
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

Added on 2026-12-05, with AP-69. In session 10 the human could not tell where the work
stood, and said so four times: "speak clearly", "why can't you speak plainly", "can't you
just give me what I need now". These rules are the lead's reading of that.

- **The answer comes first, in one plain sentence:** "No. It is not done." Then what is
  so, in a few lines.
- **The lead decides what it can decide.** A question goes to the human only for what is
  the human's: what to build, in which order, and what a page should show. A step that
  every option contains is done, not asked about.
- **A small fault is settled by the lead and told in one line,** once, when it is fixed.
  It gets no question, and no place in three replies.
- **What the human asked for and can see comes first.** A page's look asked for today is
  built before a part of the record planned yesterday.
- **Work that leaves the order of the slices is said to do so,** before it starts, with
  what it pushes back.
- **Where the work stands is said in the words of the Project page:** the slice, its
  work items, and which of them are done.
- **When the human asks for a thing now,** the lead gives what works now, says what it
  is not, and files the lasting form as a work item.
- **What the human agreed is not shown or asked again.** After a go-ahead on a sample,
  the lead builds it and speaks of it once more: when it is live, with where to find
  it. It offers no second look before the commit, and no file to open in place of the
  real page. Added on 2026-12-05, with AP-77: in session 12 the human answered such an
  offer with "why are you showing me this again?" and "I had approved this already".
  What the human asked for or agreed on a sample also stays through later changes: a
  change that would leave out or undo any of it names that to the human and asks,
  before it is built. Widened on 2026-12-08 by retrospective 10, AP-202: on AP-199, a
  question's options on Telegram go back to grey blocks, and on AP-182, a message on
  Telegram names a session with its name, the lead built without a part of what the
  human had chosen, or took it away with a later change, three times.
- **Before agents start on a work item, the lead says once how many steps it has** and
  that each takes minutes, so that the human does not have to ask how it is going.
- **A question comes last in the reply, and stands on its own.** The human may read
  nothing else. A message holds three questions at most, each short, and each option is
  one short line that says what is done. No option names a work item by its id alone,
  or a thing by its place, such as "the two things". Added on 2026-12-05, in session 11,
  when the human answered a question placed in the middle of a reply with "make
  questions properly". Changed on 2026-12-08 by retrospective 10, AP-202, from each
  option saying what is done, what the human gets from it and what it pushes back: on
  AP-28, the setup guide, and on AP-181, the pages write a session with its name, the
  human asked for questions more concise, three short ones at most.

## How one work item is built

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
   other tests, as its definition says. Changed on 2026-12-07 by retrospective 2,
   AP-150: lists of tests in prose were the commonest finding before code. The check was
   added on 2026-12-05: on AP-7 a rule of the lead's own was found wrong only after the
   code was built, and on AP-8 and AP-39 this check found the gaps first.
4. **The lead writes the brief** and starts one developer.
5. **The developer writes the code** until `npm test` passes, then reports.
6. **The lead does not run `npm test` here.** The developer ran it and reports its
   counts, and the reviewer runs it too. The lead runs it once for each work item, on
   the commit as it will be pushed: "Committing and pushing" above, step 3. Changed on
   2026-12-07 by retrospective 4, AP-169: until then the lead ran it here as well, and
   on AP-118 the human found that wasteful.
7. **A fresh reviewer reads the whole diff,** not the lead. The lead gives it the work
   item, the design docs and no opinion of the code, and checks each finding before
   acting on it.
8. **A tester tries the work item on a second portal,** when its "done" can be seen on a
   running portal. The lead says what should be seen.
9. **What is wrong goes back to the same developer,** with the reason. The lead fixes
   only what takes a few lines.
10. **The lead commits, pushes, then calls `finish`** on the work item, only when it is
    done and checked.

**In a design doc that is rewritten, a work item's rules are written where the thing is
said,** in place of the older line. The lead adds no block of its own for the work item
and no "Since AP-n" mark. The reviewer of step 3 reads the lines that changed, with
`git diff`, in place of a block. The doc's table "Which work item built what" gains the
work item's row. A doc is rewritten when its status line says so: so far
[commits and pushes](../design/commits-and-pushes.md). Added on 2026-12-07, with AP-153,
at the human's word: a design doc held one block for each work item and marked changes
with "Since AP-n", 200 times, and a line left behind a change was 98 faults.
[The review of the whole record](../retrospective/whole-record-review.md), change 4,
has the figures.

**Findings are recorded when they are found,** at steps 3, 7 and 8 alike, and when the
human reports one. The lead checks each report, then records it with `finding` before
anything goes back to be fixed: a fault with who found it and whose work it counts
against, a report that does not hold as rejected, and, since AP-56, a remark that is
true and belongs to later work as for later, with the work item it concerns. The time of
the record is where rework is counted from. Added on 2026-12-05, with AP-36.
[Review findings](../design/review-findings.md) has the rules.

Steps 6 to 8 were changed on 2026-12-05. Until then the lead read every diff and made
every check on a second portal itself, and one session's context was full after six work
items. The lead's context is for the briefs, the decisions and the human.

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

The faults themselves are not listed in the note: since AP-36 they are findings on the
work item. The shape was changed on 2026-12-05, with AP-46: until then the note was one
paragraph.

## A change of look only

Added on 2026-12-05, at the human's word, after AP-73, the Item page reads at a glance.
That work item went the whole way of "How one work item is built" for a change of form
alone: about 200 lines of rules, a check of them before any code, a reviewer of the code
and a tester. The human asked whether that was overdoing it. It was. The tester found
nothing, and the reviewer of the code found one small fault that a human could see.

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
7. **The human tests it before any push.** Added on 2026-12-08, at the human's word,
   with AP-201, a session's name is amber, a look the human did not choose: the lead
   had pushed a look the human had not tried. The lead starts a second portal with the
   built look on a copy of the real record, as [running](../running/running.md) says,
   and gives the human its address as soon as it answers. It takes no pictures of it
   first: the human is the one who looks. Each change the human asks for goes on the
   second portal, for the human to test again.
8. **Once the human says it is good, the lead commits, pushes and calls `finish`.** The
   choice of a look and the word to push are taken only from what the human types at
   the terminal: a tap on Telegram may have been meant for another session's question.

**Left out, against the whole way:** the check of the lead's rules before any code, the
tester, and a test for each rule of style.

**The lead looks at a page before it calls it done.** Added on 2026-12-06, with AP-20,
the Quality page, at the human's word: the machine had no browser an agent could drive,
so the human was the first to see how a page looked. `bash tools/page-picture.sh
<address> <file.png> [width]` takes a picture of a whole page with a browser that has no
window, and the lead reads the picture: words that overlap, a table wider than the page,
a chart of the wrong size. It does so for each page that shows something new and for
each change of look, on the page of the running portal after the restart, or of a
second portal before it. A look that waits for the human's test, as step 7 of "A change
of look only" has it, goes to the human first. The first run fetches the browser, about 130 MB, into
`~/.cache`, outside the repository.

## The fast track

Added on 2026-12-07, with AP-148, at the human's word. The lead fixed a test, had it
reviewed, and committed, rebased and pushed it while the human waited to test it. The
human wants a fast track for changes, and to test before anything goes further.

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

**No test loads the whole machine.** Added on 2026-12-07, with AP-148, at the human's
word: the lead ran and then handed the human a script that kept every core busy to show
a timing failure, which slows every other session's work and tests. A timing fault is
shown by reading the test's limits, not by loading the machine.

## The lead's own check

The lead goes through this list before it hands its rules to the reviewer, and the texts
list below before it hands its texts. Each line names a risk that built something wrong
or could not be built. Cut on 2026-12-07 by retrospective 2, AP-150, from about 270
lines that grew by a line after each session while the faults against the lead stayed
at 10 to 14 for each work item: [the review of the whole record](../retrospective/whole-record-review.md)
has the figures. A session adds no line here; a retrospective changes the list.

**Rules, before step 3 above:**

- **Each fact about the portal that a rule leans on is read in its code or tried on a
  record, and the block says where.** A state the portal can reach, what it takes in,
  what it writes for no data, how a tool is called and what it refuses. "Only a note can
  be of whitespace alone" was wrong: a finding and a handoff can be too. A done work item
  is never archived, a cost with no report is "no data", not 0, and a skill's call of a
  tool that leaves out a field the tool needs is refused. Merged on 2026-12-06 by
  retrospective 1, AP-145, from two lines: a rule that is wrong was 19 faults on the ten
  newest work items done.
- **Two rules that meet are run through by hand:** the new rule with each older rule on
  the same thing, in each order.
- **Every reader is named, in or out.** The lead searches the code for each place that
  reads the same list or count, and the block says whether the changed thing is in it.
- **What another service, git, systemd or Node does is tried on this machine,** before it
  is written as a rule, and the block names the command it was tried with: its docs alone
  are not enough. Changed on 2026-12-08 by retrospective 9, AP-191: a rule that is wrong
  was 11 faults on the newest work items, among them what git does to a changed file and
  what systemd leaves enabled.
- **A pattern for a text from outside says which characters each part may hold,** and is
  tried on what must not pass.
- **A rule that waits or tries again says what ends it,** and how long it can hold a lock
  or a human at most.
- **A time that a rule names says which clock gives it,** at which moment, and how it is
  rounded.
- **Each step that a rule takes has its other outcomes:** a file that cannot be opened
  or written, a command that fails, and a run that stops part way. The block says what
  is left after each, and what the next run does with it. Widened on 2026-12-08 by
  retrospective 9, AP-191, from files alone: a rule with a gap was 10 faults on the
  newest work items, most of them a script's step that fails or stops part way.
- **The rule says what an answer may cost,** how often it reads the record, and the lead
  measures it on a copy of the real record before the commit.
- **Who may do it:** a done work item, one that another session holds, and a session
  that is unknown, has ended or was taken for dead.
- **Every doc that states the changed thing changes with it,** older blocks of the same
  doc included: the lead searches the docs for each address, key, count and section the
  block names.
- **A page's block is held against "Rules for every page"** in
  [the pages](../design/pages.md), after a real answer is read on the running portal,
  and against the sample the human agreed, in its saved form and not a later trial of
  it. Widened on 2026-12-08 by retrospective 8, AP-189: three of the six newest
  contradictions were between a block and the agreed sample of the timeline.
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

The three before these, the one on names and the one on numbers were added on
2026-12-05, from the 15 faults that came back on AP-53, this build grouped into slices.
The last three were added on the same day, from the 7 faults on AP-81, this build
grouped into epics.

**Whether it works is read from the record, by a retrospective.** The skill
`/retrospective` sorts the faults into kinds, judges the changes made before by their
figures, and changes the agents' rules, these two lists among them. `finish` and the
briefing say when one is due. The lead no longer counts its faults by hand at the end of
a session: AP-129 took that count out on 2026-12-06, after retrospective 1, AP-145, ran.
[The retrospective](../design/retrospective.md) has the rules.

**A reviewer's remark that is true and belongs to later work is not a rejected finding.**
Rejected means the reviewer was wrong. Since AP-56, on 2026-12-06, the portal has an
outcome of its own for such a remark: it is recorded with `finding` and `forLater`, the
id of the work item it concerns, and the portal adds it to that work item as a note. A
remark about work that no work item holds yet gets its work item first. A finding for
later that is rejected or withdrawn afterwards keeps its note: the lead adds a note there
that says so.

## How a work item is written

Added on 2026-12-05, with AP-41 and AP-46. The human reads the work items on the portal,
without the repository open. Until then most of them said only where to look, such as
"Slice 2 of docs/build/plan.md: to build", and their notes were one long block.

[The texts](../design/texts.md) has the shape of every text an agent writes on the
portal: the title, the description, the note, the closing note, the finding and the
handoff. The `/lead` and `/handoff` skills carry the same shapes. What holds for this
build beyond them:

- **The shapes hold however the work item is made:** with `claim`, with `defect`, or
  through REST.
- **A work item that falls short is rewritten,** not left: `manage` with the action
  `edit` changes its title, description or kind, since AP-25. Done work items keep the
  words they had.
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
  `git push origin HEAD:main`: "Several sessions at once" above has the steps. Changed on
  2026-12-05, with AP-57, at the human's word: until then nothing was pushed unless the
  human asked, and 13 commits had piled up on the machine. Only committed work is pushed,
  and a work item is committed only once its checks pass.

## Review

Each work item is reviewed before it is committed, as step 7 above says. Then each slice
ends with a work item that checks it as a whole, before the human sees it. Added on
2026-12-07, with AP-152: of this build's first 25 defects, 16 were seen only on the real
portal or by the review of a whole slice, which the check of one work item cannot see.
[The review of the whole record](../retrospective/whole-record-review.md), part 2, has
them.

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
   Added on 2026-12-07, with AP-155. Changed on the same day, with AP-25, the work item
   that lets agents correct the record: this line said AP-25 would give a way to close a
   slice, and it does not. Closing a slice comes with the portal's slice "You see an
   agent check a slice, close it and say what it saw", whose other work items are not
   created yet.
