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
| Lead | The main session, on Fable | This doc and the `/lead` skill | Talks to the human. Writes each work item's brief. Writes the failing tests for the record's rules. Runs `npm test`, checks the findings, commits and finishes the work item on the portal. |
| Developer | A sub-agent on Sonnet or Opus | `.claude/agents/developer.md` | Writes the code for one work item until the checks pass. |
| Reviewer | A fresh sub-agent on Opus | `.claude/agents/reviewer.md` | Reviews each work item before it is committed, and a whole slice before the human sees it. Changes nothing. |
| Tester | A sub-agent on Sonnet | `.claude/agents/tester.md` | Tries a work item on a second portal with real Claude Code sessions, and reports what it saw. Changes nothing. |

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

Before `/handoff`, which records the handoff on the portal and ends the session:

1. **Run the tests** and report the result as it is. Failing tests go into "left".
2. **Update the docs table** in `CLAUDE.md` if a doc was added, moved or removed.
3. **Commit locally** what is finished and not yet committed, under its work item's id.
   What stays uncommitted goes into "left". Push what is committed, as "Commits" below
   says.
4. **Restart the portal** when `src/` changed and the portal runs as a service:
   `bash tools/portal-service.sh restart`. It does not pick up new code by itself. When it
   runs in the human's terminal, say in "left" that it still runs the older code.
   [Running the portal](../running/running.md) has the commands. Added on 2026-12-05.
   A session in a folder other than the main one does not restart it: "Several sessions
   at once" below says what it does in place of this step.

After `/handoff`, the lead's last reply ends with one line: type `/clear` before the next
`/lead`. Added on 2026-12-06, with AP-88.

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

- **The main folder** is the clone. The portal's service runs its code, and the record
  is in its `data/`.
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

- **The human says which session builds what.** With no word on it, a session takes
  work from a slice that no other session builds in. A session builds in the slice of
  the work item it holds, and while it holds none, in the slice of the one it held last.
  When every slice with open work has a session in it, it asks the human.
- **Before a claim, the session reads what the others hold,** in its briefing or on the
  Activity page. When its work item and one of theirs would change the same file under
  `src/` or `test/`, it takes other work, or asks the human.
- **A file that several sessions must change,** such as the table in `CLAUDE.md` or this
  doc, is not a reason to wait. It is settled when the commits meet, as below.

**Taking in the other sessions' commits**

- **Before each claim, when nothing in the folder is uncommitted:** `git fetch origin`,
  then `git rebase origin/main`. It is after the human's go-ahead, so the start of a
  session stays as it is, and the work begins on what the other sessions pushed.
- **At the start of a session, with changes that are not committed, nothing is taken
  in.** They are settled first: they are what a session that ended badly left.
- **In the main folder, the portal is restarted** when the commits that came in changed
  `src/`. `git log --oneline HEAD..origin/main -- src/`, run before the rebase, lists
  them.
- **When another session asks the main folder for a restart, it is done at once,** in
  the middle of a work item too, as long as nothing under `src/` is uncommitted there
  and the folder has no commit of its own that is not pushed:
  `git fetch origin`, then `git merge --ff-only origin/main`, then the restart. The
  merge works beside changes in other files. A file changed on both sides stops it: its
  changes are put aside with `git diff <file>` into a patch, the file is put back with
  `git checkout`, and the patch is laid on again with `git apply --3way` after the
  merge. A developer or a reviewer at work in the folder is told that the code moved.
  Changed on 2026-12-05, with AP-76: the human waited for a restart behind the main
  folder's whole work item, and asked why.

**Committing and pushing**

In every folder, once the work item's checks pass:

1. **Commit,** as "Commits" below says. The work is then safe in a commit, whatever the
   next steps meet.
2. **See whether another session pushed since:** `git fetch origin`, then
   `git log --oneline HEAD..origin/main`. When it lists a commit: `git rebase origin/main`,
   then `npm test` again, on this session's commit and theirs together.
3. **Push:** `git push origin HEAD:main`. It is the same command in every folder.
4. **A push that is refused** means another session pushed in between. Go back to
   step 2. With many sessions that can happen more than once for one work item.

- **A conflict in the rebase is settled by the session that meets it,** so that what
  each side changed is kept, then `git rebase --continue`. When it cannot tell what the
  other change meant, it undoes the rebase with `git rebase --abort`, which leaves its
  commit as it was, and asks the human.
- **Tests that fail after the rebase** are fixed in the same commit, with
  `git commit --amend`, before the push. A work item still has one commit.
- **A rebase writes the commit anew.** The portal keeps the one from before, as "no
  longer on a branch". That is expected. Taking in the others' commits before each claim
  keeps it rare.

**Restarting the portal**

The service runs the code that is in the main folder at the moment of the restart.

- **Only a session in the main folder restarts it,** and only when nothing under `src/`
  is uncommitted in its folder: at its end as before, when it took in commits that
  changed `src/`, and at once when another session asks for it.
- **A session in any other folder asks for it,** with one message to the session in the
  main folder that names its commits, as soon as it pushed a change to `src/`.
- **A session in any other folder never restarts it.** A restart from there would run
  whatever the session in the main folder has half built.
- **When its own commits changed `src/`, it asks the session in the main folder itself**
  to take them in and restart, right after the push: it finds that session with
  `ListAgents` and writes to it with `SendMessage`, naming the commits. It does not ask
  the human to carry the message. Only when no session is live in the main folder does
  it say in "left" that the portal still runs the older code. Added on 2026-12-05, with
  AP-77: in session 12 the human was told to pass the word on, and was angry.
- **With no session in the main folder, the portal runs the older code** until one
  starts there. That session takes the commits in before its first claim, as above, and
  restarts.
- **A call to the portal that fails while the session in the main folder restarts it**
  is made again after 10 seconds. A restart takes a few seconds, and each call stands
  alone. Only when it fails again is the portal down, and the human is told.
- **Never `install` the real service or start the real portal in a folder other than the
  main one.** The scripts refuse it: the portal would run on an empty record.

**The tester**

A tester starts its second portal on a free port that it chooses itself, from the code
of its own session's folder. So the testers of several sessions can run at the same
time.

**Handing off**

A session that starts is shown only the last handoff. Until AP-70, handoffs of sessions
that worked at the same time are all shown, is built:

- **Before `/handoff`, the session reads every handoff newer than the one it was shown
  at its start,** with the command below. `SHOWN` is the number of the session whose
  handoff the briefing showed. For each newer handoff the command prints the session and
  the time, then its "left" and its "learned". It prints nothing when no session handed
  off in between.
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
for handoff in json.load(sys.stdin)['handoffs']:
    if handoff['session'] == int(sys.argv[1]):
        break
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
- **Before agents start on a work item, the lead says once how many steps it has** and
  that each takes minutes, so that the human does not have to ask how it is going.
- **A question comes last in the reply, and stands on its own.** The human may read
  nothing else. Each option says what is done and what the human gets from it, and what
  it pushes back. No option names a work item by its id alone, or a thing by its place,
  such as "the two things". Added on 2026-12-05, in session 11, when the human answered
  a question placed in the middle of a reply with "make questions properly".

## How one work item is built

1. **The lead claims the work item** on the portal, then reads the design doc it needs.
2. **For a work item in `src/record/`, the lead writes the failing tests first.** They
   follow the "Tests" rules in the developer's definition.
3. **A fresh reviewer checks the rules the lead settled alone,** after the lead has gone
   through "The lead's own check" below. The reviewer checks them before the tests are
   final and before any code. The lead writes them into the design doc and gives the
   reviewer that block, the design docs and the code that reads the same events. It asks
   for contradictions, for rules two developers would build differently, and for missing
   tests. Added on 2026-12-05: on AP-7 a rule of the lead's own was found wrong only
   after the code was built, and on AP-8 and AP-39 this check found the gaps first.
   With the block, the lead hands the reviewer "The lead's own check" below, each line
   that applies answered with where the block settles it, and the reviewer checks each
   answer too. Changed on 2026-12-06 by retrospective 1, AP-145: a rule with a gap was
   the most common fault, 29 on the ten newest work items done, though the lists name
   most of them, so the lead was reading past a line.
4. **The lead writes the brief** and starts one developer.
5. **The developer writes the code** until `npm test` passes, then reports.
6. **The lead runs `npm test` itself.** The developer's report is not proof. It reads
   the output cut down to the counts and the failures.
7. **A fresh reviewer reads the whole diff,** not the lead. The lead gives it the work
   item, the design docs and no opinion of the code, and checks each finding before
   acting on it.
8. **A tester tries the work item on a second portal,** when its "done" can be seen on a
   running portal. The lead says what should be seen.
9. **What is wrong goes back to the same developer,** with the reason. The lead fixes
   only what takes a few lines.
10. **The lead commits, pushes, then calls `finish`** on the work item, only when it is
    done and checked.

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
5. **The lead runs `npm test` itself.**
6. **A fresh reviewer reads the whole diff once,** against real answers of the portal.
   What it finds and is real is recorded and fixed. There is no second read.
7. **The lead commits, pushes and calls `finish`.** The human looks at the real page and
   says what is wrong. That is a new work item, or a defect.

**Left out, against the whole way:** the check of the lead's rules before any code, the
tester, and a test for each rule of style.

**The lead looks at a page before it calls it done.** Added on 2026-12-06, with AP-20,
the Quality page, at the human's word: the machine had no browser an agent could drive,
so the human was the first to see how a page looked. `bash tools/page-picture.sh
<address> <file.png> [width]` takes a picture of a whole page with a browser that has no
window, and the lead reads the picture: words that overlap, a table wider than the page,
a chart of the wrong size. It does so for each page that shows something new and for
each change of look, on the page of the running portal after the restart, or of a
second portal before it. The first run fetches the browser, about 130 MB, into
`~/.cache`, outside the repository.

## The lead's own check

Added on 2026-12-05, with AP-54, at the human's word: the findings are recorded so that
they steer the work. On that day the record had 126 faults against the lead on eight
work items and 19 against the developer. Nearly all of the lead's were caught before any
code, and their count did not fall from one work item to the next: each session's lead
made the same kinds again. These two lists are those kinds. Before it hands its rules or
its texts to a reviewer, the lead answers each line of one that applies with where its
block settles it, and hands the answers to the reviewer with the block. Since
retrospective 1, AP-145, a retrospective changes them, as "Whether it works is read from the record, by a
retrospective" below says.

**Rules, before step 3 above.** For each address or tool:

- **What it takes:** each field, whether it is needed, and what a missing one or one of
  the wrong type gets.
- **What it answers,** key by key, and its status as a number.
- **Each refusal:** its status, whether it comes before or after the sign of life, which
  comes first when two apply, and its line word for word when a test pins it.
- **What "the same" and "differs" mean:** the exact text, with nothing trimmed.
- **What it records when nothing changes.** Not "nothing is recorded" or "adds no
  event": with a session named, the sign of life is still recorded. The rule names the
  kind of event that is not added.
- **Who may do it:** a work item of any status, a done one, one that another session
  holds, and a session that is unknown or has ended.

**The edge cases.** Every list of tests, of the record, of a tool or of a page, is held
against this list case by case, and the block says for each case its test or why it
cannot happen:

- None, one and many, and a count of a thousand or more, with its thousands separated.
- A half, rounded, and a figure of 0 beside one with no data.
- A text of whitespace alone, and one that ends in a line break.
- Two things at one moment, a tie, the first and the last.
- The same number in another project, and an unknown project.
- Each state the thing can be in, an archived one and one brought back included.
- The mirror case: when the title alone is tested, the description alone is too.
- Each column of a table, and each refusal.

Merged on 2026-12-06 by retrospective 1, AP-145, from the lines on cases that were spread
over the lists below: a test case missing was 26 faults on the ten newest work items
done, most of them a case of this list.

For each rule of the record, in the lead's tests:

- **A test that fails without the rule.** A test that cannot fail is not one.
- **After each refusal, nothing changed:** the state, and the events.
- **The test file passes Biome and the type check** before it is handed over:
  `npx biome check --write <file>`.
- **A test on times compares their text,** from `toString()`. `assert.deepEqual` takes
  any two `Temporal.Instant`s as equal, so a test that compares the times themselves
  cannot fail.
- **A rule that no test can see says so,** with who checks it in place of a test.

For each rule of a tool or of a script:

- **The session that asks is a case of its own.** One that was taken for dead comes back
  with the call: it may get its work item back, and its answer starts with another line.
- **A rule that waits or tries again says what ends it:** what the tries are counted
  for, what starts the count anew, and how long it can hold a lock or a human at most.
- **Everything else that runs the same code is named,** with what it does now: `install`
  beside `send`. The lead reads who calls the function before it writes the rule.
- **Each rule of a new block has a case in its list of tests,** and each case can be
  written with the helpers the tests have. What the helpers lack is named in the block,
  and so are the settings every test runs with.

For each page that shows something new:

- **A case said for one page is said for each page that shows the same thing.** An
  empty message in the feed's line is an empty message in the Item page's table too.
- **A case the answer cannot give is named as such,** with the line the page writes for
  it. Not "the page has no line for it".
- **What is muted, and what is a mark, is said,** and whether a test pins it.
- **A case of "The edge cases" is listed under the page whose answer can hold it.**
- **The block is held against "Rules for every page", rule by rule,** in
  [the pages](../design/pages.md): the page's address, missing data that is not zero,
  each rate with its count, each estimate marked, each thing linked.
- **A real answer is read before the rules are written,** on the running portal: each
  key that may be missing, each figure of 0, each row with no model. The block says what
  the page writes for each.
- **Each cell and each line has its words, word for word:** one and many, what stands
  between two things in one cell, and whether a line ends with a full stop. An example
  is not a rule: two examples that differ are two readings.
- **One thing has one wording in every table of the page,** and the wording of the page
  that shows it already.
- **What the address does first is read in its code,** when the page hands a thing on to
  it: which of two refusals comes first.
- **A row that the period cuts says so.** A row of a thing that began before the period
  holds only what fell in it, and reads as the whole unless the page marks it.
- **What the human chose is not added to in silence.** A column or a row that the choice
  did not name is said in the block, with the reason.

For the docs:

- **Every doc that states the changed thing changes with it:** the records, the API, the
  pages, the texts, the skills and their examples.
- **The older blocks of the same doc too.** A line that an earlier work item wrote, and
  that the new block changes, is changed there or gets a "Since AP-n" beside it. The
  lead searches the doc for each address, key and section the new block names.
- **A count in an older line is searched for too:** "three kinds", "all three", "the
  three events". A new kind makes each of them wrong.

For each rule that leans on something outside the rules:

- **Each fact about the portal that a rule leans on is read in its code or tried on a
  record, and the block says where.** A state the portal can reach, what it takes in,
  what it writes for no data, how a tool is called and what it refuses. "Only a note can
  be of whitespace alone" was wrong: a finding and a handoff can be too. A done work item
  is never archived, a cost with no report is "no data", not 0, and a skill's call of a
  tool that leaves out a field the tool needs is refused. Merged on 2026-12-06 by
  retrospective 1, AP-145, from two lines: a rule that is wrong was 19 faults on the ten
  newest work items done.
- **What a command of git prints is tried before it is written as a rule,** in a scratch
  clone, with the case the rule is about.
- **A pattern for a text from outside says which characters each part may hold,** and
  the lead tries it on what must not pass: another host, a part of "." or "..", a
  letter that only looks like the plain one, a mark that ends the part early.
- **What another service or Node does is tried, or read in its docs, before it is
  written as a rule:** how Telegram counts the characters of a message, which of its
  codes means "try later", what `fetch` throws and where its code sits. A few lines of
  Node against a local port show the last.
- **A time that a rule names says which clock gives it, at which moment, and how it is
  rounded.** A test stops the portal's clock, so a length of time measured with it
  reads 0.
- **A file that a rule reads or writes has its two other outcomes:** what happens when
  it cannot be opened, and when it cannot be written. A write that fails every 5
  seconds must not repeat what came before it every 5 seconds.
- **The older tests that the new rule breaks are named,** with their files: a test that
  compares a whole answer breaks with each new key.
- **So does a test that writes an answer by hand,** which no longer fits the answer's
  type. The lead searches `test/` for a key the answer has already, such as
  `deadSessions`, and names each file that has it.

The line on the older blocks and the one on the sign of life were added on 2026-12-05,
after session 13. They were 6 of the 22 faults against the lead on AP-78, AP-79 and
AP-80, the three work items that built epics: older lines left as they were came back
on AP-79 and AP-80, and the sign of life on AP-78 and AP-79.

The lines on a page were added on 2026-12-06, after session 15. They were 6 of the 9
faults against the lead on AP-58, commits and pushes shown on the pages. Two more of the
9 were older lines of a doc left as they were, which the list had already.

The lines on a tool or a script were added on 2026-12-06, after session 16. They were 13
of the 18 faults against the lead on AP-89, `look_up` names the session that holds a
work item, and AP-90, the repository's script tries again when the portal is not
reached.

The lines on what is outside the rules, and the one on a count, were added on
2026-12-06, after session 18. They were 12 of the 33 faults against the lead on AP-93,
each line of the Activity feed names its work item, AP-94, a commit's id leads to the
commit on GitHub, and AP-97, the Activity page says how long each run took. Of the other
21, 13 were kinds the lists had already: older lines of a doc left as they were, and a
rule with no case in its list of tests.

For a rule that changes what a list or a count holds:

- **Every reader is named, in or out.** The lead searches the code for each place that
  reads the same things, and the block says for each list, count and place whether the
  changed thing is in it. A figure that is not built yet is named as left to the work
  item that builds it.
- **Two rules that meet are run through by hand:** the new rule with each older rule on
  the same thing, in each order. "It comes back at the place it had" met "an order that
  changes nothing is not recorded", and did not hold.
- **A read that names a session has its refusals in order too:** the input, the
  project, the session, and only then the thing read.
- **A tool's own refusal comes before any call of the API,** so it records no sign of
  life. The rule says so.

For the brief:

- **A test on a real answer is asked for,** for each page and each tool, and a test
  that every other list stays as it was.
- **Each figure the block names has a test asked for,** with a period of days where the
  figure has one.
- **The brief asks for nothing the developer's rules forbid.** The lead reads
  `.claude/agents/developer.md` against each thing it tells the developer how to build,
  such as where a value is kept.

The lines on a list or a count and on the brief were added on 2026-12-06, after session
17. The faults against the lead did not fall: 9 on AP-26, the order of open work, 4 on
AP-47, an empty part of the last handoff reads "none", 20 on AP-24, the search by text,
and 17 on AP-27, a work item can be archived and brought back. Older lines of a doc
left as they were came back on all four, though the list has them: the search of the
docs must be for each status, list and count the block names, not only for its
addresses.

The five lines on a block held against the rules for every page, on a real answer and
on words were added on 2026-12-06, after session 19. The faults against the lead did not
fall: 10 on AP-37, the Quality page's figures for sub-agents and for defects, 9 on
AP-44, its figures for faults caught, 8 on AP-38, its figures for each week, and 15 on
AP-20, the Quality page. On the three work items of figures they were a rule with no
case in its list of tests, older lines of a doc left as they were, a tie or an edge not
settled, and an older test that breaks and was not named: kinds the lists had already.
On the page, 9 of the 15 were of the five kinds above.

The three lines on a row that the period cuts, on what the human chose and on a state
the portal can reach were added later on the same day, in session 19. The faults against
the lead still did not fall: 12 on AP-56, a reviewer's remark about later work has an
outcome of its own, and 15 on AP-55, the faults caught for each work item. On both, about
half were kinds the lists had already: older lines of a doc left as they were, a rule
with no case in its list of tests, and words not given word for word. The lists are long
enough that the lead reads past a line; the next thing to try is a reviewer of the rules
that is handed the lists themselves and asked to tick each line off.

For an answer that a page asks for again and again:

- **The rule says what the answer may cost:** how often it reads the record, and that it
  does so once for an answer and not once for each thing listed. Every read of the
  record goes through the whole log of the project. Since AP-33 the log is in memory,
  and a read still goes through every event of it. Since AP-120 the claims, the runs
  and the work items are kept too, and `bash tools/time-answers.sh` times every answer
  on a record of any size.
- **The lead measures it on a copy of the real record before the commit,** each part of
  the answer by itself, and writes the figures into the design. The copy is made by
  reading the record's file, and is removed after.
- **An aim of time is checked against the profile before it is a rule:** the parts the
  rules keep must add up to it. On AP-120 the rules asked 0.3 seconds of the Quality
  page and kept too little to reach it.
- **A figure not measured yet is written in no doc as so.** "It stays under 0.3
  seconds" waits for the measure; until then the doc says where the figure will be.
- **A tool the rules describe is listed as work,** each option it gains included. The
  rules of AP-120 described an option the command did not have.

The lines on a test that writes an answer by hand and on what an answer may cost were
added on 2026-12-06, after session 23. AP-40, the section "Work" on the Activity page,
had 12 faults against the lead, up from 8 on AP-102. Two were older tests not named. One
was the cost: as first built, the new part of the answer read the record about 60 times
and added 4.5 seconds to each update of the page, which no test and no check on a second
portal showed, since their records are small.

The three lines on an aim of time, a figure not measured and a tool the rules describe
were added on 2026-12-06, after session 29. AP-120, answers stay fast on a record of
100,000 entries, had 22 faults against the lead, up from 19 on AP-33. Most of the others
were kinds the lists had already: cases the test did not have, and older lines of a doc.

The two lines on a test on times and on a rule no test can see, and the line on what the
brief asks for, were added on 2026-12-06, after session 26. AP-33, every answer is
worked out in about a tenth of the time, had 19 faults against the lead, up from 8 on
AP-96, the search box on the Project page. Three were of these kinds. Of the other 16,
most were kinds the lists had already: 4 older lines of a doc left as they were, 5 rules
with no case in the tests, and a list of tests that did not match the test file.

The three lines on another service, on a clock and on a file were added on 2026-12-06,
after session 21, which built Telegram. Its faults against the lead did not fall: 10 on
AP-104, the design of step 1, then 21, 14, 11, 19, 7 and 8 on the six work items it
built, and 11 on AP-114, the design of questions and answers. All but 5 were caught
before any code. Two kinds the lists had already came back on nearly every one: older
lines of a doc left as they were, and cases missing from the list of tests. The worst
two were rules that an older rule defeats: a form's POST against the door's check for
JSON, and a question with no time limit against a session found dead after 30 minutes.
"Two rules that meet are run through by hand" names that kind.

Session 31 added no line. AP-123, a retrospective can be started, taken over and
closed, had 12 faults against the lead, and AP-124, the portal says when one is due,
had 9. All but 2 were caught before any code. They were kinds the lists have already:
older lines of a doc left as they were, on both; cases missing from the list of tests,
on both; and what the code already does read wrongly, such as a task's creation
believed to reach Telegram and a cause believed to be recorded only by `finish`.

Session 33 added no line either: the first retrospective was due to sort these findings
into kinds, and did so as retrospective 1, AP-145, in session 34. AP-128, the Quality page shows retrospectives and kinds of fault,
had 23 faults against the lead, and AP-142, its second part, 31. All but 2 were caught
before any code. Most were kinds the lists have already: older lines of a doc left as
they were, cases missing from the list of tests, and test helpers the cases need not
named. New on AP-142: a rule that leaned on code without reading it, the closing note
believed found the same way by the page, the record and Telegram, and a key named as one
the feed already treats in its own way.

Session 30 added no line either: a retrospective is due, and sorts its findings. It built
questions on Telegram. Its faults against the lead: 13 on AP-115, a question is recorded,
answered and closed; 9 on AP-116, the waiting command; 8 on AP-117, the question reaches
the chat; 5 on AP-133, which doings close a question; and 5 on AP-146, the question
always written at the terminal. All but 4 were caught before any code. Most were kinds
the lists have: older lines of a doc left as they were, on every one, and cases or the
older tests that break missing from the list. New: a thing kept that a later work item
needs, dropped (a message's number, which a reply on Telegram is matched by); a key that
is not one across the things it names (a chat's number is the same for every bot); and
words an agent reads read as an agent reads them, the last first (a tool's answer that
said to end the turn before the waiting command was started).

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
- **A work item that falls short is rewritten,** not left: `POST .../items/{item}/edit`
  changes its title, description or kind. Done work items keep the words they had.
- **The id a work item has in the build plan,** such as `S4-01`, goes under `More:`.

## The brief

A developer knows its own rules already. The brief adds only what changes from one work
item to the next:

- the work item's id and what "done" means for it;
- the design docs to read, by path;
- the files it may change;
- the tests the lead wrote for it, if any.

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

Each work item is reviewed before it is committed, as step 7 above says. Then, at the end
of each slice, before the human sees it:

1. The lead starts a fresh reviewer with the slice's commits and the design docs. It does
   not pass its own opinion of the code.
2. The lead checks each finding before acting on it.
3. A fault in a done work item is a defect. It is filed on the portal with `defect`,
   or claimed as a new work item of kind defect when it is fixed at once. Its cause, the
   work item that introduced the fault, is named at its finish. It is fixed before the
   slice is shown.
