# The whole record, reviewed

Written on 2026-12-06 by a sub-agent, at the human's word, after retrospective 1, AP-145.
It reads the whole record of this build, not the findings alone: cost, time, defects,
findings, handoffs, notes, git and the agents' rules. It changed nothing on the portal.

## Summary

- **The record:** 35 hours of clock, 34 sessions, 111 work items done, $705, 27.9 hours of
  agents' working time, 25 defects found, 974 faults caught before a work item was done.
- **The lead is the costly role:** 54% of the money. A third of all money, $229, is spent
  before any code: the lead writes rules and a reviewer checks them.
- **Faults against the lead did not fall:** 10 to 14 for each work item, from the first day
  to the last, while the lead's own check grew from 20 lines to 68.
- **The count follows how much the lead writes,** about 5.7 faults for each 100 lines of
  rules. It does not follow the lead's model, nor the size of the code.
- **About 1 in 7 of those faults would have built something wrong.** The rest are a case
  missing from a list of tests written in prose, exact words, or an older line of a doc.
- **No defect was of those kinds.** Of 25 defects, 16 were seen only on the real portal or
  by the review of a whole slice. Both look where the check of one work item cannot.
- **What the human found is not in the record:** at least 14 faults of how the lead
  talks, asks and paces the work. None is a finding with the human as its finder.
- **The first three changes below** cut what the lead writes and what the check before
  code reports. Suggestion 1 of retrospective 1 goes the other way: try it on a few work
  items first, with its cost.

## How the figures were worked out

- **Source:** the portal's REST answers and its raw log, read on 2026-12-07 at 02:22 UTC,
  and `git log`. Times are UTC. Four sessions were still live, so the figures move.
- **Cost and time start on 2026-12-05 at 17:15 UTC,** when telemetry was switched on.
  Sessions 1 to 4, 15 done work items and the first 38 commits have no cost.
- **A reviewer's run counts as "check of the rules before code"** when it started before
  the work item's first developer. That rule is mine. It is wrong for a few work items,
  such as AP-120, answers stay fast on a record of 100,000 entries.
- **The lead's cost is split by step** by the time of each of its requests against the
  starts of the sub-agents on the work item it held.
- **Judgements are mine,** made on the one-line text of each finding, and marked as such.

## 1. Where the money and the time go

**By role**

| Role | Cost | Share | Working time |
| --- | --- | --- | --- |
| Lead, the main session | $378.10 | 54% | 12.5 hours |
| Developer | $159.46 | 23% | 8.4 hours |
| Reviewer | $142.94 | 20% | 6.7 hours |
| Tester | $10.54 | 1.5% | 1.5 hours |
| Other sub-agents: searches, and 13 runs with no name | $14.19 | 2% | 0.8 hours |

**By step**

| Step | Cost | Share |
| --- | --- | --- |
| Lead writes the rules and the texts | $80.57 | |
| Reviewer checks the rules before code | $73.26 | |
| Lead, from the start of that check to the developer's start | $66.39 | |
| Lead, after a check of texts with no code | $8.30 | |
| **Before any code** | **$228.52** | **32%** |
| Developer | $159.46 | |
| Lead, while the developer builds | $39.35 | |
| Reviewer of the code | $63.30 | |
| Lead, from the code review to the finish | $72.62 | |
| Tester | $10.54 | |
| Lead, before the developer, with no check of the rules | $15.98 | |
| **The code** | **$361.25** | **51%** |
| No work item held: starts, ends, talk with the human | $76.25 | 11% |
| Lead alone on a work item | $25.04 | 4% |
| Other sub-agents | $14.16 | 2% |

- **Rework after a fault in the code** is at least $35.37, 5% of the money, and 97 minutes.
  It is the portal's own figure, and a floor. The work went back to the developer once on
  41 of the 63 work items whose closing note says, and never more than twice.
- **Rework of the rules is not in that figure.** The lead spent $43 between the end of a
  check of its rules and the developer's start, on 50 work items: it records the
  findings, mends the rules and writes the brief.
- **Starting and ending a session is cheap:** $43 in all, over 30 sessions.

**By model and effort,** all roles together

| Model and effort | Cost | Share | Requests |
| --- | --- | --- | --- |
| fable-5-2, high | $288.98 | 41% | 2,454 |
| opus-5-5, medium | $233.19 | 33% | 4,204 |
| opus-5-5, high | $150.70 | 21% | 2,407 |
| sonnet-5-5, medium | $31.69 | 4.5% | 1,289 |
| haiku-5-5 | $0.67 | 0.1% | 1,714 |

- **The lead, on work items that went the whole way:** on fable-5-2 high, 38 work items,
  13.0 faults against the lead and $9.1 for each. On opus-5-5 high, 10 work items, 13.5
  faults and $12.2 for each.
- **The developer:** on opus-5-5 medium, 38 work items, 2.6 faults, $2.44 and 7.0 minutes
  for each. On sonnet-5-5 medium, 19 work items, 2.9 faults, $1.00 and 6.0 minutes. On
  opus-5-5 high, 10 work items, 2.0 faults, $4.25 and 10.2 minutes.
- **The reviewer:** on opus-5-5 medium, 108 runs at $0.92 and 2.7 minutes each. On high, 24
  runs at $1.80 and 4.7 minutes.
- **These rows do not compare like with like.** Sonnet built 11 of its 19 work items as
  changes of look, and the opus-5-5 high rows are the newest work items.

**By kind of work.** 58 features with figures cost $506.41, $8.73 each. 27 tasks cost
$75.76, $2.81 each. 11 defects cost $30.07, $2.73 and 6.9 minutes of working time each.
$76.26 fell outside any work item, and about $17 is on work items not done yet.

**One work item that goes the whole way** costs $9.75 and takes 22 minutes from claim to
finish, at the median. The 48 of them are 66% of all the money, $468.

| Part | Cost | Clock, median |
| --- | --- | --- |
| Rules written, to the start of their check | lead $1.45 | 2.5 minutes |
| Check of the rules, mending, the brief | reviewer $1.28, lead $1.21 | 6.0 minutes |
| The developer builds | developer $2.77, lead $0.55 | 6.9 minutes |
| Code review, fixes, tester, commit | reviewer $1.03, tester $0.21, lead $1.25 | 7.2 minutes |

A work item with a developer and no check of its rules costs $4.44, on 19 work items.
Most are changes of look, so the two figures are not the same work.

**Why the lead costs most.** Its average request carries 180,000 tokens of context. By my
estimate from the record's own prices, $136 of its $378 is reading that context again,
$130 is what it writes and thinks, and $104 is new context written. A request above
300,000 tokens costs $0.13, and one under 100,000 costs $0.08.

**The costliest work items**

| Work item | Cost | Why |
| --- | --- | --- |
| AP-115, a question an agent asks is recorded, answered and closed | $17.1 | 312 lines of rules, 856 of code, 2,048 of tests |
| AP-27, a work item can be archived and brought back | $16.7 | The lead's share is $8.0: 45 tests of its own, 17 faults |
| AP-142, the Quality page shows suggestions | $16.1 | 31 faults against the lead, the most on a coding work item |
| AP-126, suggestions are made and judged | $16.1 | 349 lines of rules, 1,052 of code, 2,122 of tests |
| AP-65, a repository tells the portal of each commit and push | $15.1 | 12 faults against the developer, the most |
| AP-58, commits and pushes are shown on the pages | $14.8 | 492 lines of rules, three checks of them, lead $8.9 |

No work item is far out: the ten costliest are $150, 24% of what work items cost. The
money is the usual way times the number of work items. One that went the whole way added
197 lines of rules, 426 of code and about 1,000 of tests, at the mean.

## 2. Defects, and what the human found

**The 25 defects, by how they were found**

| How | Count | Which |
| --- | --- | --- |
| Seen only on the real portal: real size, real time, a restart | 8 | AP-39 late reports dropped, AP-45 restart says OK too early, AP-83 a test wrote to the real record, AP-87 the Project page takes 2 seconds, AP-90 a push lost in a restart, AP-111 and AP-121 Telegram's first try, AP-143 a test that fails now and then |
| The review of a whole slice | 8 | AP-60 and AP-84 a slice or epic named by number alone, AP-61 and AP-85 one thing written twice, AP-62 a count in a doc, AP-91 tests on answers written by hand, AP-112 and AP-113 Telegram after a turn off |
| A reviewer, while it read the code for a later work item | 4 | AP-47 and AP-95 an empty text read back, AP-82 a slow git hook, AP-139 the script follows a redirect |
| How the agents work, seen by the human or a session | 3 | AP-76 a restart made to wait, AP-89 `look_up` names no holder, AP-146 a question sent to Telegram only |
| Seen on a live page or answer | 2 | AP-86 a line of the feed read as another's, AP-101 two figures out of order |

- **Causes:** 10 defects have one. AP-51, a work item can be placed in a slice, and AP-65,
  the repository's script, caused two each. Nine of the 10 came from work whose rules a
  reviewer had checked first.
- **What they have in common:** each needs something the check of one work item does not
  have. The real record and the real clock, for 8. Two work items side by side, for 8.
  A human at the other end, for 3.
- **What let them through:** tests and the tester run on a small new record, and tests
  stop the clock. The review of a whole slice is the only step that reads across work
  items, and it ran on at least four slices. Seven slices read "to be checked" today.
- **A defect is cheap to mend:** $2.73 and 7 minutes. Its cost is that a human or a late
  review has to find it. Thirteen are open. AP-45, the restart that says OK too early, is
  open since 2026-12-05, and three handoffs tell the next session to wait around it.

**What the human found.** No finding has the human as its finder, though the `finding`
tool takes `human`. From work items, handoffs and the build guidelines, the human pointed
out at least these:

- Work items that said only where to look, and texts in one block: AP-41 and AP-46.
- "Speak clearly", four times in session 10: AP-69.
- Questions not asked in the agreed shape, in four sessions: 5, 11 (AP-74), 24, and 34
  (AP-146).
- The same thing shown or asked twice, and a message to carry between sessions: AP-77.
- Too much process for a change of look: AP-75. A restart made to wait: AP-76.
- Pace, three times: "two hours with nothing new on a page" in session 11, a long run of
  status lines in session 13, "this is taking too long" in session 17.
- A page too bare, AP-66, a text that said what exists and not what it proposes, AP-40,
  and a session started in a used window, AP-88.

All are about talk, pace and how a thing reads. None is about a rule of the record. Of
the 13 kinds of fault, one is near them: "a step of the way of working skipped", 2 faults.

## 3. Findings

**The trend, on work items that went the whole way, in the order they were finished**

| Work items | Faults against the lead, each | Of them before code | For each 100 lines of rules | Against the developer, each |
| --- | --- | --- | --- | --- |
| First 10, from AP-21 | 14.4, median 11 | 10.3 | 6.9 | 3.1 |
| Next 10, from AP-78 | 11.9 | 11.0 | 6.2 | 3.5 |
| Next 10, from AP-94 | 13.1 | 11.9 | 5.1 | 3.6 |
| Next 10, from AP-55 | 12.4 | 11.1 | 5.7 | 2.5 |
| Last 8, from AP-124 | 13.8 | 12.2 | 5.2 | 1.9 |

- **The lead: flat.** The first row holds AP-46, texts follow one shape, with 48 faults.
- **The developer: falling,** from about 3.3 to 1.9 for each work item.
- **The lead's rate for each 100 lines of rules fell by a quarter.** It wrote more rules
  for each work item, 149 lines at first and 236 at the end, so the count stayed.
- **The count goes with the lines of rules:** the correlation is 0.52 on 48 work items.
  With the lines of code it is 0.03. The third of work items with the fewest rules had 8.1
  faults before code, and the third with the most had 15.4.
- **At least 662 of the 799 faults against the lead came before any code.**

**Are the 13 kinds a useful split?** Partly.

- **The sorting is sound.** I read 83 findings across all 13 kinds. Three were under the
  wrong kind and five could go either way: 90% to 96% right.
- **The split says what the reviewer saw, not what it would have cost.** Kinds 1 to 5 hold
  800 of the 966 sorted faults, 725 of them against the lead. All five say one thing: the
  lead's block of rules was not complete. A gap that would have closed every waiting
  question after 30 minutes and a missing full stop are one kind.
- **So it leads back to the list.** All three suggestions of retrospective 1 change lines
  of the lead's own check, as each session did before it.
- **Faults against the developer split well:** of 175, 65 are a test case missing, 35 the
  same thing written twice, 30 code that does the wrong thing, 18 code shaped badly, 14
  work done too often. Code that does the wrong thing is 0.45 for each work item.

**Does the check before code catch real risks?** I read 90 of its findings, drawn at
random from the 573 on work items that went the whole way, and judged each.

| What the finding was | Of 90 | Share |
| --- | --- | --- |
| Would have built wrong behaviour, or a rule that cannot be built | 13 | 14% |
| A case missing from the list of tests, an order of refusals, exact words | 51 | 57% |
| An older line of a doc, a count, an example | 26 | 29% |

- **The 13 are worth the check.** Among them: a second portal would have sent its
  messages to the human's Telegram; a failed write would have sent one message again every
  5 seconds without end; a title such as `<b>` would have been eaten.
- **That is about 1.6 real risks for each work item,** for $2.50 and 6 minutes. The check
  pays for itself. The other 86% is what makes it look as if the lead does not learn.
- **The middle row comes from the form of the rules.** Each block ends in "Tests to have",
  a list of tests in prose: at least 900 lines of the design docs. The reviewer is asked
  for "rules two developers would build differently" and for "missing tests", so it
  reports each case the prose leaves out. The developer then writes the real tests, and
  the reviewer of the code checks those again: 65 faults of that kind.
- **The last row comes from the form of the docs.** A design doc keeps one block for each
  work item and marks changes with "Since AP-n", 200 times. Each new block makes older
  lines wrong.
- **My judgement has a margin.** With other eyes the first row could be 10% or 20%.

**The figures of retrospective 1 do not agree with each other.** Its summary and the build
guidelines say 35, 22 and 21 of 117 findings for the three kinds. The portal's figures for
the three suggestions say 29, 26 and 19. The 117 is the ten newest finished work items.
The 35, 22 and 21 are the work items numbered AP-127 to AP-144, which hold 125. Three of
the ten had no check before code, and one is the retrospective itself.

## 4. Handoffs and notes

- **A count of the faults against the lead** is in 21 of the 29 handoffs, and 11 say it
  does not fall. Each time the answer was new lines in the lead's own check.
- **Learned lines are carried, not put away.** Of 208 lines under "learned", 90 start
  with "From session". "The human wants no more work suggested at a session's end" was
  carried 14 times and is in no doc. "Read which files a work item changes" 10 times.
  "Never install the service in the second folder" 5 times after the scripts refused it.
- **Left lines are carried too.** A stopgap on port 4280: 15 handoffs. "AP-92, a rebased
  commit shows once, waits for the human's choice": 14. "Slice 7 reads to be checked": 12.
  "AP-102 is in no slice and no epic": 9, and one call would settle it.
- **Learned three times, never made a step:** "a review of the whole slice found what no
  single review saw", in sessions 13, 15 and 21.
- **Learned four times:** an answer's time is measured on a copy of the real record,
  because tests have small records.
- **Why they are carried:** a session is shown only the newest handoff until AP-70,
  handoffs of sessions that worked at the same time are all shown, is built. So each
  session copies what it was shown.

## 5. The way of working

**Is the lead's own check helping?** A little, at best.

- It grew from 20 lines on 2026-12-05 to 68 a day later, in 13 steps. The faults for each
  work item did not move. The rate for each 100 lines of rules fell by a quarter, which
  may be the check, or may be the lead writing more words for each rule.
- A lead on another model had the same count, 13.5 against 13.0. The count measures the
  reviewer and the amount of rules more than the lead's care.
- The doc says it itself, at least seven times: most faults were "kinds the lists had
  already".
- **Suggestion 1 of retrospective 1** has the lead answer each line that applies, for each
  work item, and the reviewer check each answer. That adds writing for the costliest role
  and reading for the reviewer, on all work items, to chase findings of which 14% matter.
  It may also raise the count, since the reviewer has more to check.
- **Suggestions 2 and 3** merge lines. They are harmless and small: 68 lines became 64.

**Steps and what they catch**

| Step | Cost | What it caught |
| --- | --- | --- |
| Check of the rules before code | $73 for the reviewer, $66 for the lead until the developer starts | At least 662 faults, about 1 in 7 a real risk |
| Review of the code | $63 | 168 faults against the developer, 24 of them wrong behaviour, and faults in the lead's tests and brief |
| Tester | $10.54, 47 runs | 4 faults and one defect, AP-39 late reports dropped; 5 reports rejected |
| The lead looks at a picture of the page | cents | 5 faults of look on 4 work items |
| Review of a whole slice, at least four times | not told apart; a reviewer's run costs $1 to $2 | 8 defects |

Nothing is wasteful by its own price. The check before code is the one whose output is
mostly not worth recording one by one. The review of a whole slice and the look at the
page are the best for their price.

**What keeps going wrong and no finding records**

- **No slice is closed.** Seven read "to be checked". Closing a slice is not built.
- **The portal runs older code** when no session is in the main folder: said in three
  handoffs. Sessions in other folders may not restart it.
- **Short sessions:** 12 of 34 finished one work item or none. Session 27 died after 14
  seconds. **Long sessions:** 7 reached the limit of their context, about 366,000 tokens.
- **Commits written twice:** 48 of the portal's 220 commits are no longer on a branch,
  from rebases between sessions.
- **Questions to the human:** one is recorded, since the tool is new. How often the human
  was asked, and how long they waited, cannot be read. Waiting inside claims is 5.7 hours.
- **Restarts and runs of the tests** cannot be counted: the record keeps a tool's name and
  time, not its command. Of the shell commands longer than 15 seconds, half end within
  20 to 30 seconds, so the tests are not where the time goes.

## 6. The changes, ranked

The savings are estimates. Each change should be tried on five to ten work items and read
from the record, as a retrospective does.

| # | Change | Evidence | What it costs |
| --- | --- | --- | --- |
| 1 | **Take the lists of tests out of the rules.** The lead writes what the thing does and the cases that are not plain. The developer writes the tests, and the reviewer of the code checks them. The lead still writes its failing tests for the record's rules. | 232 faults are a test case missing, 126 of them before code. 57% of the check's findings are of this kind. Faults follow the lines of rules, 5.7 for each 100. | An edit of the guidelines, steps 2 to 4, and of the lead's own check. Risk: an edge case with no test. The code review finds 65 of those already. |
| 2 | **Give the check before code a bar, in the reviewer's definition.** A fault is a contradiction with an agreed rule or with the code as it is, a rule that would build wrong behaviour, or a rule that cannot be built. All else goes to the developer as one list of open details, to settle and report. | 14% of its findings are real risks. The reviewer's definition says nothing of this check, and the lead's own words ask for the two commonest kinds. | A section in `.claude/agents/reviewer.md`. Risk: the reviewer's judgement of what matters. Faults against the lead should fall from about 11 to 2 to 4 for each work item, and mean something. |
| 3 | **Cut the lead's own check to the lines that name real risks, about 15, and add no line after each session.** Try suggestion 1 on five work items before it holds for all. | 20 lines became 68 with no fall. Same count on another lead model. The doc says seven times that the kinds were there already. | An hour of editing. Keep the lines behind the 13 real risks: two rules that meet, a fact read in the code, what another service does, what ends a wait, a file's other outcomes, what an answer costs. |
| 4 | **A design doc says what the portal does now, once.** A work item's block is folded into it when the work item is done, and the "Since AP-n" marks go. | 98 faults are a doc left behind a change, and 29% of the check's findings. 12,400 lines of design for 26,600 of code, read by each reviewer and developer. | The largest: about one session for each of the four longest docs, $20 to $40 each, and the human's agreement, since the docs are agreed. |
| 5 | **Each slice gets a work item that checks it:** the review of the whole slice, and a run of its pages and answers on a copy of the real record with the real clock. | 16 of 25 defects were found only in these two ways. Seven slices wait. | A line in the guidelines and in the tester's definition. About $2 to $4 for each slice. |
| 6 | **Record what the human points out as a finding, with `human` as its finder,** and give retrospectives a kind for how the lead talks, asks and paces. | At least 14 such faults, none recorded. Questions were asked wrongly in four sessions. | One line in the `/lead` skill. Nothing to build. |
| 7 | **A line carried into a second handoff becomes a line of a doc or a work item, and is dropped.** Build AP-70, handoffs of sessions that worked at the same time are all shown. | 90 of 208 learned lines are carried. Left lines are carried up to 15 times. | One rule in the `/handoff` skill. AP-70 is one work item. |
| 8 | **Count a suggestion's figure only on work items that had a check before code,** and correct the 35, 22 and 21 of 117. | Three of the ten work items "before" had no such check. Two sets of work items are mixed. | A small change to the retrospective's reading, and three lines of the guidelines. |
| 9 | **Hand off before the lead's context passes about 200,000 tokens.** | 1,468 of the lead's requests were above it and cost $171. At the rate below it they would cost about $132. | Nothing to build. About 5% of the money. It adds starts and ends of sessions, about $1.40 each. |

- **Changes 1 to 3 belong together.** They aim at the $229 spent before code and at 725
  of the 799 faults against the lead. My guess is $1 to $1.50 less for each work item
  that goes the whole way, 10% to 15% of its cost, and 2 to 3 minutes of its 22.
- **Change 5 is the one that aims at defects.** Nothing else here would have caught more
  than a few of the 25.
- **Change 6 aims at what angered the human.** It costs nothing.
- **Not suggested:** dropping the check before code, the tester or the review of the
  code. Each is cheap for what it finds.

## What could not be read, or looked wrong

- **Before telemetry:** sessions 1 to 4, 15 done work items and 38 commits have no cost.
- **Commands are not in the record,** so restarts, test runs and questions at the
  terminal cannot be counted.
- **13 early sub-agent runs are named "custom",** $10.84. They are from before real names
  were reported, most likely reviewers and developers, and are missing from those rows.
- **15 faults against the lead have no model.**
- **The rework figure is a floor,** and leaves out the mending of rules before code.
- **The record's times are UTC and the docs' dates are local,** six hours behind.
- **14 findings are not sorted into a kind.** They were recorded after retrospective 1.
- **Not looked into:** whether 71,000 lines of tests for 31,000 of code is too many, and
  how much of the tests pin exact words.
