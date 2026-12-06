# Design: the pages

Status: agreed on 2026-12-04. The sixth page, Activity, was added and agreed on
2026-12-05. The look of the Item page was agreed on 2026-12-05, with AP-73.

Part 5 of the design, and the last. It says which pages the first version has and what
each one shows. It does not say how they look; that is decided when building. It builds
on [the records](records.md), [capture](capture.md) and
[the API and MCP surface](api-and-mcp.md).

## Rules for every page

- **Pages only show.** Nothing is created or changed from a page.
- **Pages read from the REST API.** A page shows nothing that the API does not return.
- **As of loading.** A page shows the state at the moment it was loaded, and says when
  that was. Reloading refreshes it. The Activity page is the one exception: it updates
  itself.
- **Estimates are marked.** Money and the portal's overhead are estimates and are shown as
  such.
- **Missing data is not zero.** A stretch without telemetry reads "no data".
- **Every rate shows its count.** A number such as defects per item is shown next to the
  number of items behind it, so a human can see how thin the evidence is.
- **Everything links.** Each item, session and project named on a page links to its own
  page.

## The six pages

A seventh, the Slice page, was added on 2026-12-05, with AP-52. What it shows, and what
the Project, Item and Activity pages show of slices, is in
[epics and slices](epics-and-slices.md), "The pages that show slices (AP-52)".

An eighth, the Epic page, was added on 2026-12-05, with AP-80. What it shows, and what
the Project, Item, Slice and Activity pages show of epics, is in
[epics and slices](epics-and-slices.md), "The pages that show epics (AP-80)".

### 1. Projects

The list of projects. For each one:

- name;
- items by status: open, started, done;
- open defects;
- live sessions;
- when the last handoff was.

Archived projects are listed apart, below the others.

### 2. Project

Where one project stands. It is the briefing an agent gets, written out for a human.

| Section | What it shows |
| --- | --- |
| The head | The counts of work items by status, then one line on the commits that are not pushed, and on which branches. Added on 2026-12-06, with AP-58: [commits and pushes](commits-and-pushes.md), "The pages (AP-58)". |
| Now | Each live session: the item it holds, for how long, and its last sign of life. Sessions found dead since the last handoff. |
| Last handoff | Done, left and learned, and when. |
| Started | Items that were started and are not done, with kind and title. |
| Open | Open items in their order, with kind and title. |
| Recently done | The last items marked done. |
| Recent sessions | The last twenty sessions: how each ended, its cost and its working time. |
| Search | A text search over the project's items, notes and handoffs. |

Older sessions and handoffs have no list page of their own. They are reached through item
pages and through the API.

### 3. Quality

Cost, time and defects for one project, over one of three fixed periods: the last 7 days,
the last 30 days, or everything.

**Headline numbers**

- tokens, and estimated money;
- agent working time, and waiting;
- items done;
- defects found;
- share of time spent fixing defects;
- the portal's own share of tokens (estimate);
- tokens and time not assigned to any item;
- faults caught, the share caught, and rework, at least. Added on 2026-12-05, with
  [review findings](review-findings.md), which also adds the two sections "Faults
  caught" and "Finders" and puts the faults caught beside the defects in the trends.

**By kind of work, model and effort**

One row for each combination of kind (feature, defect, task), model and effort. An item
is listed under its main agent's model and effort. When sessions with different main
models worked on one item, it is listed under the model that spent the most tokens on it,
and is marked as mixed.

| Column | Meaning |
| --- | --- |
| Items done | How many items the row covers. |
| Tokens and money | Total, and average per item. |
| Working time | Total, and average per item. |
| Elapsed time | Average per item, from creation to done. |
| Defects caused | Defects whose cause is an item in this row. |
| Defects per item | Defects caused, over items done. |

**Sub-agents**

One row for each sub-agent type, model and effort: number of runs, tokens, estimated money
and working time. Defects are not counted against sub-agents here. An item's own page
shows the full mix.

Since AP-37, on 2026-12-06: the main agent has rows of its own, by model and effort, so
that the rows hold all the tokens and money of the period, and the sub-agents whose type
is not known have rows of their own too. Each row has its share of the working time and
of the money, in percent. [The API](api-and-mcp.md), "The `totals`
address: agents and defects (AP-37)", has the rules of these rows and of the rows of
"Defects" below.

**Defects**

One row for each defect: title, status, when it was found, its cause item or "unknown",
the model and effort of the cause, how long it lived, and how long it took to fix.

**Trends**

Three simple charts, one bar per week: tokens, time (working and waiting), and defects
found.

Since AP-38, on 2026-12-06: a week starts on Monday at 00:00, by the clock of the
machine the portal runs on, as the human chose. [The API](api-and-mcp.md), "The `totals`
address: weeks (AP-38)", has the rules of the figures of a week.

### 4. Item

Everything about one work item.

- title, kind, status and description;
- notes, oldest first;
- findings, oldest first: when, who found it, the text, and whose work it counts against
  or "rejected"; and the work item's rework, at least. Added on 2026-12-05, with
  [review findings](review-findings.md);
- claims: which session held it, and when;
- elapsed time, working time and waiting;
- cost, with the full mix: each run that worked on it, main agent or sub-agent, with its
  model, effort, tokens and time;
- for a defect: its cause item, and how long it lived;
- for any item: the defects it caused;
- its commits, oldest first: when, the short id, the branch, the message, its session or
  its author, and whether it is pushed. Since AP-94, a commit's id leads to the commit
  on GitHub, the short id of a commit that has `web` is a link to its page there. Added on 2026-12-06, with AP-58:
  [commits and pushes](commits-and-pushes.md), "The pages (AP-58)";
- history: the item's events.

### 5. Session

Everything about one session.

- which agent, when it started, and how it ended: handoff, found dead, or still live;
- runs: the main agent and each sub-agent, with model, effort, tokens and time;
- claims in order: which item was held, and when;
- the handoff;
- cost and time not assigned to any item;
- the portal's own share of the session's tokens (estimate);
- stretches with no data.

### 6. Activity

Agreed on 2026-12-05.

What is happening in one project now. It is reached from the Project page, and it is the
only page that updates itself.

| Section | What it shows |
| --- | --- |
| Sessions | Each live session: which agent, the item it holds and for how long, its last sign of life, and its tokens so far. Sessions found dead since the last handoff. Since AP-102, the item it holds is followed by its slice and its epic, and the tokens by the session's money. |
| Runs | Under each live session, its runs: the main agent and each sub-agent. For each one: type, model and effort, when it started, whether it is still running or when it finished, since AP-97 with how long it has run or ran, when its last report came, its last tool run, and its tokens so far. Since AP-102, its money too. |
| Feed | The last 50 things that happened, newest first, each with its time and who did it: a session, an API caller, or for a commit with no session its author. A push, and the commits that arrived already pushed, have no who. Since AP-58, commits and pushes on the pages, the commits and the pushes among the 50 are shown, and the column is headed "Who". Since AP-93, the feed's lines name their work item, each line about a work item has its id and title, and a note, a finding and a handoff show their first words. Since AP-102, a line about a work item, other than a placing, says after its sentence which slice and which epic the work item is in now. |

**What the feed lists**

- a session took the lead, handed off, was found dead, or came back;
- an item was created, claimed, released, finished or edited, or got a note;
- a finding was recorded, rejected or withdrawn;
- a slice was created or edited, the slices were put in order, or a work item was placed
  in a slice, moved or taken out. Added on 2026-12-05, with AP-50 and AP-51: [epics and slices](epics-and-slices.md) has the sentences;
- an epic was created or edited, or a work item was placed in an epic, moved or taken
  out. Added on 2026-12-05, with AP-78 and AP-79: [epics and slices](epics-and-slices.md),
  "The rules in full", has the sentences;
- a defect was filed, or its cause was recorded;
- a work item was archived or brought back. Added on 2026-12-06, with AP-27:
  [the API](api-and-mcp.md), "Archiving a work item", has the sentences;
- work items were put first in the open work. Added on 2026-12-06, with AP-26:
  [the API](api-and-mcp.md), "The order of open work", has the sentence;
- a sub-agent started or finished;
- a commit was made, commits arrived that were already pushed, or commits were pushed.
  Added on 2026-12-06, with AP-58: [commits and pushes](commits-and-pushes.md), "The
  pages (AP-58)", has the sentences.

Single model requests and tool runs are not listed, so that the feed stays readable. They
add up in the tokens and the last report of their run. A run's last tool run is shown as
the tool's name and how long ago it ended, such as "Bash, 12 s ago": the reports say
which tool ran and for how long, not what it did. Signs of life are not listed either.

**How it updates**

- **Every 5 seconds the page asks the API again.** Claude Code sends its reports about
  every 5 seconds, so asking more often would show nothing sooner.
- **It says when it last updated.** When the portal does not answer, it says so and keeps
  what it showed.
- **Nothing is pushed to the page.** The portal keeps no connection open.

**What "live" cannot show**

These follow from [capture](capture.md): the portal sees a session only by its calls and
its reports, and nothing watches it from outside.

- **A sub-agent's start shows late.** Its run begins with its first report, and that is
  sent when its first request to the model ends.
- **Whether a run is working at this moment is not known.** A report comes after the
  request or tool run it describes. The page shows when the last report came.
- **A sub-agent's item is its session's item.** A sub-agent claims nothing.
- **A sub-agent that never reports its end** reads as running until its session hands off
  or is found dead. It happens when a session is killed.
- **Without telemetry** the sessions and the feed still show what agents called. Runs
  read "no data".

**Settled while building**

Settled on 2026-12-05, with AP-32. The Activity page is the first page built, so the
first four hold for every page.

- **A page's address** is the REST address without `/api`: the Activity page is
  `/projects/{project}/activity`. It stands behind the same door as REST.
- **A page is made on the server,** from what its REST address answers, read inside the
  portal with no second trip over the network. Everything that comes from the record is
  escaped.
- **Times are clock times of the machine the portal runs on.** "Ago" and "for" are counted
  from the time of the answer.
- **An unknown project** gets a page that says so, with 404.
- **How the Activity page updates:** a few lines of script in the page ask the portal for
  the page again every 5 seconds and put its new content in place. So the page asks for
  the page, and the page is made from the API.
- **Tokens are one figure,** the sum of the four kinds, with the kinds beside it on
  demand. Since AP-102, money stands beside the tokens of a session and of a run.
- **A run's model and effort** come from its usage. A run that used several lists each.
- **A run with no report reads "no data".**
- **Links to items and sessions** come with the pages they point to, in slice 3.

**Settled while building the Item page**

Settled on 2026-12-05, with AP-21. The Item page is the first page of one thing, and the
first that does not update itself. Its form was changed on 2026-12-05, with AP-73: where
"The Item page at a glance" below differs from a rule here, that part holds.

- **Its address** is `/projects/{project}/items/{item}`. A work item that does not exist,
  or that is of another project, gets a page that says so, with 404.
- **It says when it was loaded,** under the title, from the `asOf` of the answer:
  "As of 14:03:22. Reload to see it as it is now."
- **The sections, in this order:** the head, Notes, Findings, Claims, Time, Cost, Cause,
  Defects caused, History. Since AP-58, Commits stands between Defects caused and
  History. Cause is on a defect only. Every other section is always
  there, and one with nothing in it says so in one line, such as "No notes."
- **The head** is the id and the title, then the kind and the status, then the
  description. The description and the text of a note keep their line breaks. An empty
  description reads "No description."
- **Who** did something is "session 6", or "an API caller". Since AP-58, a commit with
  no session has its author's name, and in the feed the commits that arrived pushed and
  a push have an empty who.
- **Findings:** number, when, found by, counts against or "rejected", and the text. A
  side that has a model reads such as "reviewer (claude-opus-5-5, medium)", or
  "reviewer (claude-opus-5-5)" when it has no effort, with "mixed" after it when the
  side is mixed.
- **Rework, at least,** is one line under the findings: tokens, money and working time,
  from `rework`. With no usage and no working time it reads "none recorded".
- **Claims:** the session, from when, to when, and for how long. A claim still held reads
  "still held", and its length is counted to the time of the answer.
- **Time:** working time, waiting, and elapsed time once the work item is done. A work
  item that was never claimed reads "never claimed" in their place. One that was claimed
  and has no runs reads "no data" for its working time and its waiting.
- **"No data" for a whole work item is a stopgap** until AP-9 tells the stretches with
  no data. Until then a claim whose session reported and only waited reads "no data"
  too, and a claim with no reports beside one with reports counts as waiting.
- **Cost** has one row for each run, in the order of `runs`: its session, "main" or the
  sub-agent's type, or "sub-agent" while the type is not known, then model and effort,
  tokens, money and working time. A run that used several models or efforts has a line
  for each inside its row, with the tokens and the money of that one beside it.
- **The last row of Cost is the total** of tokens and money. It has no working time: two
  runs may work at once, so the work item's working time is the one under Time.
- **A work item with no runs** reads "no data" in place of the table, or "never
  claimed" when it was never claimed.
- **Money** is dollars with two decimals, such as "$3.52", and "under $0.01" for less
  than a cent that is not zero. Its heading says "Money (estimate)".
- **A length of time** is written one way on every page: "12 s", "4 min", "2 h 5 min",
  and with days from 24 hours on, "3 d 4 h". It is cut to whole seconds, never rounded
  up. The Activity page stopped at hours and now writes days too.
- **Cause,** on a defect: the work item that caused it, or "unknown" when it has none,
  and how long the defect lived when `time` has `livedMs`.
- **Defects caused:** each defect with its status.
- **History:** one line for each event of `history`, oldest first: the time, who, and
  the feed's sentence for that kind of event, written by the same function as the
  feed's. A defect's creation reads "filed the defect". A finding recorded as rejected
  is two events of one moment and reads as one line, "rejected a finding", as in the
  feed. The text of a note or of a finding is not repeated there. A sentence leaves out
  the work item the page is about where it is the one acted on, such as "added a note".
  Where it is the cause of a defect it is named, without a link, and the defect is
  linked: "recorded AP-1 as the cause of AP-3".
- **An edit,** added on 2026-12-05 with AP-41: its entry of the feed has `changed`, the
  names of what the event holds, in the order `title`, `description`, `kind`. Its
  sentence names them in that order: "changed the title of AP-7", "changed the title and
  the kind of AP-7", "changed the title, the description and the kind of AP-7". On the
  work item's own page it leaves the work item out: "changed the description". The
  values before and after are not shown.
- **Links:** each work item named under Cause and Defects caused links to its own Item
  page. The page links to its project's Activity page. On the Activity page, the work
  item a session holds and the work items named in the feed now link to their Item
  pages. Sessions get their links with the Session page.

**Settled while building the Project page**

Settled on 2026-12-05, with AP-19. The rules of the Item page for who, money, a length of
time and the line that says when the page was loaded hold here too.

- **Its address** is `/projects/{project}`, made from `GET /projects/{project}` alone.
  That address gains what the page shows:
  [the API and MCP surface](api-and-mcp.md), "A project in answers".
- **The head** is the project's name and key, the line that says when the page was
  loaded, a link to the Activity page, and the counts: "12 open, 1 started, 31 done".
  Since AP-27, archived work items are counted after the three when there is one, and
  are in none of the page's lists.
  Since AP-58 one line on the commits that are not pushed follows the counts:
  [commits and pushes](commits-and-pushes.md), "The pages (AP-58)".
- **The sections, in this order:** Now, Last handoff, Started, Open, Recently done,
  Recent sessions. Each is always there, and one with nothing in it says so in one line.
  Since AP-52 a section "Slices" comes after Last handoff, and the open work is listed
  under its slice. Since AP-80 a section "Epics" comes after Slices.
- **Search is left out** until the `search` address is built, with S4-01. The page does
  not name it. Since AP-24, on 2026-12-06, the address is built; the page's search box
  is a work item of its own, and until it is built the page still does not name it.
- **Now** lists each live session, oldest first: "session 7", its agent, the work item
  it holds and for how long, or "holds nothing", and its last sign of life as a clock
  time and how long ago. Below them, the sessions found dead since the last handoff:
  the session, its last sign of life, and the work item it held, if any.
- **Last handoff:** its session, when, and Done, Left and Learned, each with its line
  breaks kept. An empty one of the three reads "Nothing."
- **Started:** every started work item: id, kind and title, and "held by session 7" or
  "not held".
- **Open:** every open work item, in the order of the briefing: id, kind and title.
- **Recently done:** the last ten work items marked done, newest first: id, kind, title
  and when it was marked done.
- **Recent sessions:** the last twenty, newest first: the session, its agent, when it
  started, how it ended, tokens, money and working time. How it ended reads "handed off
  at 13:23:06", "found dead, last seen at 13:23:06", or "live". A session none of whose
  runs reported, which has no `lastReportAt`, reads "no data" for its tokens, money and
  working time.
- **Links:** every work item the page lists links to its Item page. An id inside the
  text of a handoff is text, and is not linked. The Item page and the Activity page now
  link to the Project page, in their heads. The Item page's link to the Activity page
  goes, on the page of an unknown work item too: the Project page has it. Sessions get
  their links with the Session page.

**The look**

Settled on 2026-12-05, with AP-66, at the human's word: the Project page was lists of
long sentences in grey, and too bare. Until then no page had a colour of its own, and
the theme followed the system's setting.

*On every page*

- **One theme: dark, of high contrast.** It does not follow the system's setting. Every
  text has a contrast of at least 7 to 1 against what it stands on.
- **Its colours:** the page `#0b0d10`, a raised surface such as a table's head `#161a20`,
  lines `#3d4654`, text `#f2f5f8`, muted text `#b4bfcc`, links `#6cb6ff`.
- **A mark** is a word in a small rounded box, with the word and the box's line in one
  colour. The word is always there: a colour never stands alone.
- **The marks and their colours:**

  | What | Word and colour |
  | --- | --- |
  | A work item's kind | feature blue `#6cb6ff`, defect red `#ff8a80`, task violet `#c9a5ff` |
  | A work item's status | open grey `#b4bfcc`, started amber `#ffc857`, done green `#7ee787`, and since AP-27 archived grey, as open |
  | A slice's state | open grey, under way blue, to be checked amber, done green. "Done" comes with closing a slice. |
  | An epic's state. Added with AP-80. | open grey, under way blue, all done green |
  | How a session ended | live green, handed off grey, found dead red |
  | Who found a fault, whose work a fault counts against, and a run. Added with AP-73. | main violet, developer blue, reviewer amber, tester green, any other name grey, "human" and "sub-agent" included |
  | A commit's state. Added with AP-58. | pushed green, not pushed amber, no longer on a branch grey |

- **A mark is used wherever a page shows one of the first five** beside the thing it belongs
  to: in a table's cell, and in the head of the Item page, of the Slice page and of the
  Epic page. Since AP-58 a commit's state is a mark too, in the Item page's section
  "Commits". Inside
  a sentence, such as in the feed, the word stays plain.
- **A table's rows** light up under the pointer. Figures stand right.

*On the Project page*

Each section shows what it showed before. Only the form changes.

- **The head** has the counts as three figures side by side, each a large number over
  its word, in the colour of that status: "26 open", "2 started", "37 done". Since
  AP-58 the line on the commits that are not pushed stands under the three figures.
  Since AP-27 a fourth figure, "2 archived", in grey, follows the three when a work
  item is archived, and the line on the commits stands under the figures.
- **Now** is a table: Session, Agent, Holds, For, Last sign of life. Holds is the work
  item's id, linked, its kind as a mark and its title, or "nothing".
- **Last handoff** names its session and its time, then Done, Left and Learned. A line
  that starts with "- " is shown as an entry of a list, without the "- ". Any other line
  is shown as it is. Left is open. Done and Learned are folded, each under its name and
  the count of its entries, such as "Done (10)", and open at a click. One with no entry
  of a list is folded under its name alone. An empty one of the three, or one of blank
  lines only, reads "Nothing." and is not folded.
- **Slices** is a table: Slice, What you see or do, State, Work items. Slice is "slice
  3", linked. State is a mark. Work items is "4 of 4", with a bar that is filled as far
  as the work items are done.
- **Epics** is a table: Epic, What it is for, State, Work items, as Slices is. Added on
  2026-12-05, with AP-80.
- **Started** is a table: Id, Kind, Title, Held by, Slice. Held by is "session 7" or
  "not held". Slice is "slice 3", linked, or empty.
- **Open** keeps its groups by slice and their headings. Each group is a table: Id, Kind,
  Title.
- **Recently done** is a table: Id, Kind, Title, Done at, Slice.
- **Recent sessions** keeps its table. How it ended starts with its mark, and the time
  follows with no comma: the mark "found dead", then "last seen at 13:23:06".
- **A link to a slice in a row has the slice's title** as the text shown under the
  pointer. So has a link to an epic in a row, since AP-80.
- **A section with nothing in it** says so in one line, as before.

**Titles in the feed**

Settled on 2026-12-05, with AP-67, at the human's word: a line such as "claimed AP-63"
tells a human nothing.

- **In the Activity page's feed, a work item's title follows its id** wherever a sentence
  names a work item with a link. The title is in round brackets and muted, after the
  link: "claimed AP-63 (The portal records a repository's commits)". Since AP-93, the
  feed's lines name their work item, one link has no title: a work item's id inside a
  commit's message, which is the author's own line.
- **A sentence that names two work items** has both titles: "recorded AP-1 (…) as the
  cause of AP-3 (…)".
- **The title is the one the work item has now,** from the entry's `itemTitle` and
  `causeTitle`.
- **The histories on a work item's page, on a slice's page and on an epic's page stay as
  they are.** Their
  entries hold no titles, and a sentence written from an entry with no title has no
  brackets.

**The Activity page at a glance**

Settled on 2026-12-05, with AP-68. The human chose four changes out of six that the lead
proposed: every line looked the same, a title was repeated on each line, and the table of
runs listed every sub-agent a session ever started.

*Lines grouped by work item*

Taken back on 2026-12-06, with AP-93, the feed's lines name their work item: the feed
has no groups and no heading rows now. "Each line of the feed says what it is about"
below has what stands in their place.

- **A group is two or more lines that follow one another in the feed and have the same
  `item`.** A line with no `item`, such as a sub-agent's, ends a group. So does a line of
  another work item.
- **A group has a heading row** across the three columns: the work item's id, linked, and
  its title, as plain text. The lines under it are written as on the work item's own page, without the
  work item: "claimed", "added a note", "recorded a finding", "finished". A cause is
  still named, with its title: "recorded AP-1 (…) as the cause".
- **A line alone stays as it is,** with the id and the title in its sentence.

*A mark for what happened*

- **Each line's sentence starts with a mark,** a word in a colour, as "The look" says:

  | What happened | Word | Colour |
  | --- | --- | --- |
  | A work item was finished | done | green |
  | A work item was claimed | claimed | amber |
  | A defect was filed, or its cause recorded | defect | red |
  | A finding was recorded, rejected or withdrawn | finding | red |
  | A sub-agent started or ran | sub-agent | blue |
  | Anything of a session: it took the lead, handed off, was found dead, came back | session | grey |
  | A commit was made, or commits arrived that were already pushed. Added with AP-58. | commit | violet |
  | Commits were pushed. Added with AP-58. | push | violet |
  | Anything else: a work item created, released, edited, placed or given a note, a slice created or edited, the slices put in order, an epic created or edited, and since AP-26 work items put first in the open work, and since AP-27 a work item archived or brought back | change | grey |

*Runs*

- **Under a session, the runs that are running are listed as before,** and each has the
  mark "running", green, in the column "Running or finished".
- **The finished runs are folded** under one line with their count, such as "9 finished
  runs" or "1 finished run", and open at a click as the same table. With none, there is
  no fold.
- **A fold that the human opened stays open** when the page updates itself.
- **A run says how long it has run or ran,** in the column "Running or finished". Added
  on 2026-12-06, with AP-97, at the human's word.
  - **A running run** reads "running for 44 min": the mark "running", then "for" and the
    length of time from its `startedAt` to the answer's `asOf`.
  - **A finished run** reads "finished 10:24:23, ran 4 min": the length of time from its
    `startedAt` to its `finishedAt`.
  - **The length** is written by the rule for a length of time on every page: "12 s",
    "4 min", "2 h 5 min".
  - **An end that is not after the start** reads "0 s". So does a run whose only report
    is its end, which starts when it ended, and a running run whose start is after
    `asOf`: a sub-agent's start is told by Claude Code's clock.
  - **A run with no report** says its length too, before its cell "no data".
  - **It is the time that passed, not the working time.** A sub-agent's start is its
    first report, so its length can be a little short.
- **The feed's column "Who" stays on one line,** by its style. Added with AP-97. No test
  pins a style.

*One line for a sub-agent*

- **A sub-agent that has finished has one line,** at the time it finished: "the reviewer
  sub-agent ran for 43 s", or "ran for 1 min", by the rule for a length of time on every
  page. Its line for the start is no longer in the feed. When its start is not known,
  the line reads "the reviewer sub-agent finished", as before.
- **A sub-agent that is still running** keeps its line for the start.
- **The feed's 50 lines are counted after this,** so a finished sub-agent takes one of
  them, not two.

**Each line of the feed says what it is about**

Settled on 2026-12-06, with AP-93, at the human's word: a line such as "filed the defect"
or "recorded a finding" did not say of what, its work item stood in a heading row above
it, and the words of a finding were on another page.

*No heading rows*

- **The feed has one row for each entry.** Lines of one work item that follow one
  another are not grouped, and no row is a heading. This takes back "Lines grouped by
  work item" above.
- **Every sentence about a work item names it,** with its id, linked, and its title, as
  "Titles in the feed" says, and as a line alone was written until now: "claimed AP-63
  (…)", "finished AP-63 (…)", "filed the defect AP-63 (…)", "added a note to AP-63 (…)",
  "recorded a finding on AP-63 (…)", "recorded AP-1 (…) as the cause of AP-3 (…)". No
  sentence changes its words.
- **Nothing else of the feed changes:** its 50 lines, their order, the column "Who", the
  marks, and the one line for a sub-agent. Since AP-102, a sentence about a work item is
  followed by the work item's place: "Where a work item is, and what a session cost"
  below.

*The words under a sentence*

Five kinds of entry have a second line under their sentence, in the same cell of the
column "What happened":

| Entry | The second line | It needs |
| --- | --- | --- |
| `note-added` | the excerpt of `text` | `text` |
| `finding-recorded` | "found by reviewer, counts against main:", then the excerpt of `text` | `text`, `foundBy`, `countsAgainst` |
| `finding-rejected` | "found by reviewer:", then the excerpt of `text` | `text`, `foundBy` |
| `finding-withdrawn` | "found by reviewer:", then the excerpt of `text` | `text`, `foundBy` |
| `session-handed-off` | the excerpt of `done` | `done` |

- **"reviewer" and "main" stand for the entry's `foundBy` and `countsAgainst`,** written
  as they were recorded. They are plain words here, not marks as on the Item page.
- **The closing note of a work item is a note,** so its line shows its first line too.
- **The excerpt of a text** is worked out in these steps, the same for all five:
  1. The text is split into lines at each line feed.
  2. Each line loses the whitespace at both its ends, as JavaScript's `trim` takes it
     away. A carriage return is whitespace.
  3. The first line that is not empty then is taken. A text with no such line has no
     excerpt.
  4. A line that starts with "- ", the mark of a list's entry, loses these two
     characters, and then the whitespace at its start.
  5. A line of more than 140 characters is cut to its first 139. Whitespace at their end
     is removed, and "…" is added. A character is counted as `Array.from` counts it, so
     that none is cut in two.
- **A second line is written only when the entry has every key it needs and the text has
  an excerpt.** Otherwise the row has its sentence alone: for a finding, without "found
  by" too. The feed's answer always has the keys, so only a text with no excerpt is a
  case the answer can give. The portal takes in a note and a finding's text of
  whitespace alone, and a handoff's `done` that is empty or whitespace alone.
- **The excerpt is plain text.** It is not read as a text with parts: no subject is
  shown in bold, and nothing between backticks is shown as code. A backtick is shown as
  it is.
- **A row with a second line has one mark,** the one its sentence starts with.
- **A `finding-recorded` entry with no `countsAgainst`** is a case the feed's answer
  cannot give. It lacks a key it needs, so its row has the sentence alone.
- **An id in an excerpt is text and is not linked,** as in every text the pages show.
  The excerpt is escaped.
- **The second line is an element of its own,** after the sentence:
  `<div class="said">The first line.</div>`. For a finding, its lead is muted and the
  excerpt is not:
  `<div class="said"><span class="muted">found by reviewer, counts against main:</span> A held claim is not refused.</div>`.
  A test pins the element, its class, the muted lead and the words. No test pins a
  style.
- **Nothing in the second line is a mark.**

*A work item's id in a commit's message*

- **The line of a commit links each work item its message names,** where the id stands
  in the message's line. The link's text is the id, and no title follows it.
- **Which ids are linked** is said by the entry's `items`: the ids its message names
  that are work items of the project now. An id of the message that is not in `items`
  stays text, and so does everything else of the message.
- **Where an id stands** is found by the rule of [commits and pushes](commits-and-pushes.md),
  "A commit's work items and its session": the id has no letter, digit or hyphen
  directly before it and no letter or digit directly after it. So "AP-9" is not found
  inside "AP-90", nor inside "XAP-9". A letter is one of A to Z or a to z, and a digit
  one of 0 to 9, as there. The pages read nothing of the record's code, so the page has
  the rule a second time, and its tests pin the same edges.
- **An id that stands twice in the line is linked twice.**
- **An id of `items` that is not in the line gets no link.** The entry's `message` is
  the first line of the commit's message, and an id may be named below it.
- **An entry with no `items`** has its message as text, as before. It is the entry of a
  commit marked "(names no work item)".
- **The short id of the commit stays text.** A link to the commit on GitHub is a work
  item of its own. Since AP-94, a commit's id leads to the commit on GitHub, the short id is a link
  when the entry has `web`: [commits and pushes](commits-and-pushes.md), "A commit's
  link to GitHub (AP-94)".

*What stays as it is*

- **The histories** on a work item's page, a slice's page and an epic's page: their
  sentences have no titles and no second line. A history's events hold the text of a
  note and of a finding, and the page leaves them out of the line it writes, as before:
  the Notes and the Findings sections of the same page show them whole.
- **The Commits section of a work item's page:** a commit's message is text there, and
  an id in it is no link.

*The cases the tests have*

- **The record:** a note's entry has its `text`, whole, with its line breaks and the
  whitespace at its ends. A handoff's entry has its `done`, whole. A fault's entry has
  `text`, `foundBy` and `countsAgainst`. A finding recorded as rejected, one that was
  rejected later, and one that was withdrawn each have `text` and `foundBy` and no
  `countsAgainst`. A fault's own entry keeps its `countsAgainst` after the fault was
  rejected, and after it was withdrawn. Of two work items that each have a finding 1,
  the rejection of the second has the text of the second. A finding that was rejected
  and then withdrawn keeps `text` and `foundBy` in both entries. A fault recorded with
  the ids of two runs has neither id in its entry.
- **The answer:** each of the keys above is in what `activity` answers. A commit that
  names one work item, two with the later id named first, one that is no work item
  beside one that is, and none. A commit that names an id whose work item is created
  after it has it in `items` from then on, and `namesNoWorkItem` until then.
- **The excerpt:** one line; several lines; empty lines first; a carriage return before
  the line feed; a line that starts with "- "; "-  x" with two spaces, which is "x"; a
  line of "-" alone; exactly 140 characters, which is not cut; 141 characters; a line of
  142 characters that starts with "- ", which is 140 without its mark and is not cut; a
  cut that ends on a space; a character of two code units at the cut; an empty text and
  whitespace alone, which have no excerpt; a first line such as "Tests: `npm test`
  passes", which is shown as it is written.
- **The feed's rows:** two lines of one work item that follow one another are two rows,
  each with its id and title, and no row is a heading. A note, a fault, a rejected
  finding, a withdrawn one and a handoff, each with its second line. A note of
  whitespace alone, a note's entry with no `text`, a fault's entry with no
  `countsAgainst`, and a handoff's entry with no `done`: the sentence alone. So are a
  finding of whitespace alone, which has no "found by" either, and a handoff whose
  `done` is empty. A text with `<` in it is escaped. A row with a second line has one
  mark.
- **The tests of before that go or change:** in `test/pages/feed-section.test.ts`, the
  tests of a group: its heading row, a line under it without its id, a placing written
  as "it", and the escaped heading. In `test/pages/activity-page.test.ts`, the line
  "under the heading of its work item". In `test/pages/feed-commits.test.ts`, the
  commit's line that ends a group. Each is rewritten for a line that names its work
  item, or goes when another test has its case.
- **A commit's line:** one id linked; two different ids; one id twice; an id of `items`
  that the line does not have; "AP-9" in `items` and "AP-90" in the line; an id in the
  line that is not in `items`; no `items`; an empty message.
- **A work item's history** with a note and a finding: no second line.

**Where a work item is, and what a session cost**

Settled on 2026-12-06, with AP-102, at the human's word: a line of the feed named its work
item and not the slice and the epic the work item is in, and the page showed tokens with
no money. [The API](api-and-mcp.md), "Where an entry's work item is", has the keys.

*The place of a work item*

- **The place of a work item** is the slice and the epic it is in now, written "· slice
  10 · epic 3": for each of the two that it has, a muted "·", a space, and the link as a
  row names it, "slice 10" to the Slice page and "epic 3" to the Epic page, each with
  its title as the text shown under the pointer. The slice comes before the epic, and
  one space stands between the two.
- **With a slice alone** it is "· slice 10", and with an epic alone "· epic 3". **With
  neither, nothing is written:** no dot and no space.
- **As it is written in the page:**
  `<span class="muted">·</span> <a href="/projects/AP/slices/10" title="The figures of quality">slice 10</a> <span class="muted">·</span> <a href="/projects/AP/epics/3" title="What the portal measures">epic 3</a>`.
  A test pins the muted dots, the two links, their titles and their order. A title is
  escaped. No test pins a style, and nothing of the place is a mark.
- **In the feed, the place follows the whole sentence** after one space, in the same
  cell, and before the second line when the row has one. It never stands inside the
  sentence: "claimed AP-63 (…) · slice 10 · epic 3", and "brought AP-63 (…) back · slice
  10 · epic 3", whose sentence ends with "back". It is read from the entry's `itemSlice`
  and `itemEpic`.
- **The line of a placing has no place:** an entry of `item-placed` or of
  `item-placed-in-epic`, whose sentence names a slice or an epic already. The feed's
  answer gives these entries the two keys all the same, and the page does not read them.
- **A sentence that names two work items,** "recorded AP-1 (…) as the cause of AP-3
  (…)", is followed by the place of AP-3, the defect, which is the entry's `item`. The
  cause has no place in the line.
- **A line with no work item has no place:** a session's, a sub-agent's, a slice's and
  an epic's own, the open work put in order, a commit's and a push's. Their entries have
  neither key.
- **In a session's line, the place follows the work item's title** after one space, and
  the comma follows it directly: "Holds AP-38 feature The Quality page's figures for
  each week · slice 10 · epic 3, for 5 min." It is read from the session's `slice` and
  `epic`. A session whose work item is in neither reads as before, and so does one that
  holds no work item.
- **Two cases the answer cannot give:** an entry with `itemSlice` or `itemEpic` and no
  `item`, whose row would have the place after its sentence, since the row reads the two
  keys alone; and a session with `slice` or `epic` and no `item`, which reads "Holds no
  work item." with no place.

*Money*

- **A session's line says its money** after its tokens, as a sentence of its own:
  "Tokens so far: 30,932,886. Money so far (estimate): $21.40." It is the `costUsd` of
  every total of `usage` of every run of the session, added up before it is written.
  The money is plain text, with no element around it and nothing under the pointer:
  `Tokens so far: <span title="…">30,932,886</span>. Money so far (estimate): $21.40.</p>`.
- **A session none of whose runs reported** reads "Tokens so far: no data." as before,
  and has no sentence of money.
- **The table of runs gains a last column, "Money (estimate)",** after Tokens, and its
  figures stand right as those of Tokens do. A run's cell is the `costUsd` of every
  total of its `usage`, added up. The table of the running runs and the folded table of
  the finished ones both have it. Its heading is
  `<th class="number">Money (estimate)</th>` and a run's cell
  `<td class="number">$3.52</td>`, the money as plain text. A test pins both.
- **A run of several models has one figure of money,** as it has one of tokens.
- **A run with no report** keeps its one cell "no data", which spans five columns now.
- **A run that reported and has no usage** reads "$0.00", beside its tokens "0".
- **Money is written by the rule of the Item page:** dollars with two decimals, such as
  "$3.52", "under $0.01" for less than a cent that is not zero, and "$0.00" for zero.
- **The answer has `costUsd` already,** in each total of a run's `usage`. Nothing of the
  answer changes for the money.

*What stays as it is*

- **The histories** on a work item's page, a slice's page and an epic's page: the place
  is written by the feed's row, not by the sentence, so no line of a history has one.
- **The table of the sessions found dead:** the work item a dead session held is named
  as before, with no place.
- **The Project page:** its section "Now" names what a live session holds as before,
  and its answer does not gain `slice` and `epic` on a session.
- **The Item page:** its Cost section and its figures are as before.

*The cases the tests have*

- **The record:** an entry of a work item in a slice has `itemSlice` with the number
  and the title, and no `itemEpic`. One in an epic alone has `itemEpic` and no
  `itemSlice`. One in both has both, and one in neither has neither key. A claim made
  before the placing has the place too. After a move, every entry of the work item has
  the slice moved to, and after a taking out none has `itemSlice`, while `itemEpic`
  stays. The same for an epic. An edit of the slice's title, and of the epic's, shows in
  every entry. Each kind of entry with `item` has the keys: a creation, a defect filed,
  a claim, a finish, an edit, a note, a fault, a rejection, a withdrawal, a cause, a
  placing in a slice, a placing in an epic, an archiving and a bringing back. On a
  cause, the keys are the defect's, with the cause in another slice and another epic.
  An entry with no `item` has neither, in a project whose work items have both: a
  session that took the lead, handed off, was found dead and came back, a sub-agent's, a
  slice's and an epic's creation and edit, the slices put in order, the open work put in
  order, and the three entries of commits and pushes, of which the commit names a work
  item that is in a slice and an epic. Reading the feed adds no event to the log. A
  slice 1 and an epic 1 are told apart. A
  work item of another project in that project's slice 1 has that slice's title, and
  the first project's entries keep theirs.
- **The answer:** `activity` answers the two keys in an entry. A live session that holds
  a work item in a slice and an epic has `slice` and `epic`, each with `number` and
  `title`. One whose work item is in a slice alone has no `epic`, one whose work item
  is in neither has neither, and one that holds nothing has neither. `GET
  /projects/{project}` answers the same session with no `slice` and no `epic`. A
  session found dead that held a work item in a slice and an epic is answered in
  `deadSessions` as before, with no `slice` and no `epic`.
- **The feed's rows:** the place after a slice and an epic, after a slice alone, after
  an epic alone, and none with neither. A title with `<` and `"` in it is escaped. A row
  with a second line has the place before it. The line of a cause has the place once,
  at its end. A placing in a slice and a placing in an epic whose entries have the keys
  have no place. The line of a bringing back has the place after "back". An entry with
  `itemSlice` and no `item`, which the answer cannot give, has the place after its
  sentence. A real answer of the portal, with a work item claimed in a slice and an
  epic, makes the row with its place.
- **A session's line:** the place with both, with a slice alone, with an epic alone;
  none with neither; "Holds no work item." as before, also for a session with `slice`
  and `epic` and no `item`, which the answer cannot give.
- **Money:** a session's line with two runs, one of two models, reads the sum. A sum
  under a cent reads "under $0.01". A session with reports and no usage reads "$0.00".
  A session with no data has no sentence of money. The table's heading has the column
  last, in the table of the running runs and in the fold. A run's cell with one model,
  with two, and with no usage. The "no data" cell spans five columns.
- **A work item's history** made from an entry that has the two keys: no place.
- **The tests of before that change:** in `test/pages/runs-table.test.ts` and
  `test/pages/activity-page.test.ts`, the "no data" cell of four columns, and each test
  that pins the table's heading or the end of a session's line. In
  `test/record/work-item-slices.test.ts` and `test/record/work-item-epics.test.ts`,
  the tests that compare whole entries of placings, which gain the two keys, and the one
  that says a placing in a slice names no epic. The tests of the activity's feed in
  `test/api/work-item-slices.test.ts` and `test/api/work-item-epics.test.ts` stay as
  they are: each ends with the work item taken out, so no entry of theirs has a place.

**The Item page at a glance**

Settled on 2026-12-05, with AP-73, at the human's word, on a sample of the page that the
human saw. Until then the page showed its description and its notes as blocks of plain
text, its cost and its time only far down, and one line of history many times over.

The page shows what it showed before. Only the form changes. Where this part differs
from "Settled while building the Item page", from "The look" or from the Item page's
line in [epics and slices](epics-and-slices.md), this part holds. The page of a work
item that does not exist, and the Slice page, stay as they are.

*The order*

- **From the top:** the head, the figures, the description and the closing note, then
  the sections Notes, Findings, Time, Cost, Cause, Defects caused, Commits, History.
- **Claims is no section of its own any more.** Its table is in Time.
- **Cause and Defects caused stay as they are.** Cause is on a defect only, as before.
- **The section of commits,** which AP-58 brought on 2026-12-06, stands after Defects
  caused and before History, as [commits and pushes](commits-and-pushes.md) says.

*The head*

- **The first line** is muted and small. It has the project's key, linked to the Project
  page, then " / ", then the slice: "slice 3", linked, a colon and the slice's title. A
  work item in no slice has "in no slice" there. The line "In slice 3: …" under the
  marks, and "In no slice.", are gone. Since AP-80 the epic follows the slice, after
  another " / ": "epic 2", linked, a colon and the epic's title, or "in no epic".
- **The title** has the id first, muted, then the title. The tab's title stays as it is.
- **Under the title is one line:** the mark of the kind, the mark of the status, then,
  muted, the sentence that says when the page was loaded, worded as before.

*The figures*

A row of figures follows the head. Each is a large number over its words. The number is
in the colour of text and the words are muted.

| Words | Number | When it is there |
| --- | --- | --- |
| "working time" | The working time, as Time writes it: a length, or "no data". | Always |
| "elapsed" | The elapsed time, as Time writes it. | When the answer's `time` has `elapsedMs` |
| "cost (estimate)" | The total money of Cost, or "no data" for a work item with no runs. | Always |
| "faults found", or "fault found" for one | How many findings count against someone. A rejected finding is not counted. | Always |
| "rework, at least (estimate)" | The money of `rework`, as the rework line writes it. | When the `usage` of `rework` has at least one entry |

- **They stand in the order of the table.**
- **The number of faults is red when it is above zero,** as the mark "finding" is.
- **A work item that was never claimed has no row of figures.**

*A text in parts*

The description, the closing note and each note are written in the shape that
[the texts](texts.md) give them. The page shows that shape.

- **A blank line** is a line with nothing on it, or with white space only: spaces, tabs
  and the like. White space at the end of a line, such as the line end of a text
  written on Windows, is not part of the line.
- **A text is cut into blocks** at each run of one or more blank lines. Blank lines at
  its start and at its end are dropped.
- **The first block is shown whole,** a little larger and in semi-bold, each of its
  lines on a line of its own. In a text of the shape it is the one first line. The rule
  for lines is not used in it: a line that starts with "- " stays as it is.
- **A later block is a part** when its first line starts with one of the labels below
  and a colon, and the colon ends the line or has a space after it. The label is shown
  without its colon, as a small heading in capitals, in the colour of links. What
  stands after the colon and its space on that line is shown as a paragraph under the
  heading, when there is something. Each further line of the block is shown by the rule
  for lines.
- **The labels:** You get, Includes, Before it, Left out, More, Seen, Expected, Not
  known, Done, Checked, Design, Done so far, Next, Watch out. A label is matched as it
  is written here, capitals included. They are the labels of the texts doc: a label that
  is added there is added here.
- **A later block that is no part** is shown by the rule for lines, all of it.
- **The rule for lines** is the one of the last handoff on the Project page. A line that
  starts with "- " is an entry of a list and is shown without the "- ". Entries that
  follow one another are one list. Any other line is shown as it is, as a paragraph of
  its own. The two rules that follow are of the Item page's texts only: the last
  handoff on the Project page stays as it is.
- **An entry's subject is shown in bold,** with its colon. An entry has a subject when
  it holds ": ", and what stands before the first ": " is 30 characters at most and
  holds no full stop. "Tests: 1,434 tests pass." has the subject "Tests". The subject is
  found in the entry as it is written, backticks included.
- **A command is shown as code.** In every line of such a text, what stands between two
  backticks is shown as code, without the two backticks, when there is at least one
  character between them. They are paired from the left of the line. A backtick with no
  partner on its line stays as it is. In an entry with a subject, the subject and what
  follows it are each read for code by themselves, so no code runs across the subject's
  colon.
- **The part "More"** is muted and smaller, with a line above it.
- **Nothing else is read as a form.** An id in a text is text and is not linked.
  Everything is escaped, as before.
- **A description that is empty, or of blank lines only,** reads "No description.", as
  a muted line, and has no card.

*The description and the closing note*

- **Each is a card:** a raised surface with a line around it, and at its top a small
  muted heading in capitals, "Description" or "Closing note". The text is shown in parts.
- **The closing note is the note that was added right before the work item was
  finished.** A finish records the closing note, then the cause of a defect when it has
  one, then the finish. So, in the answer's `history`, start at the `item-finished`
  event and go one event back, and one more when that event is a `cause-recorded`. The
  event reached is the closing note's when it is a `note-added` of the same session as
  the `item-finished`. The note is the one of `notes` that this event added. The two
  are in the same order, so the third `note-added` of `history` added the third note of
  `notes`.
- **A work item has no closing note** when it is not done, or when the event reached is
  anything else: another kind of event, a note of another session, or a note of an API
  caller. Its notes are then all under Notes. A work item that a handoff marked done is
  told by the same rule.
- **A note that a session added, and then finished the work item with no closing
  note,** is taken as the closing note. The record has nothing that tells the two
  apart, and such a note says how the work ended.
- **A note added after the finish** is under Notes.
- **The card of the closing note** has, under its heading, the clock time of the note
  and who added it, muted, as a note has. Its left side has a green line.
- **The two cards stand side by side** when there are two and the page is wide enough
  for two columns of 24rem each, and one under the other when it is not.
- **A card that stands alone is at most 46rem wide:** the description with no closing
  note, and the closing note under the line "No description."

*Notes*

- **The closing note is not listed again** under Notes.
- **The heading is "Notes",** followed by the count of the notes listed, muted, when
  there is at least one.
- **Each note is a card:** its clock time and who added it, muted, then its text in
  parts. Oldest first, as before.
- **With no note listed** the section reads "No notes.", as before. That is so too when
  the only note is the closing note.

*Findings*

- **The heading is "Findings",** followed by the count of the findings, rejected ones
  included, muted, when there is at least one.
- **A tally is the first line,** when there is at least one finding: "Counts against:
  main 12, developer 4, rejected 1. Found by: reviewer 16, human 1." Each name is a mark
  for who, as "The look" has them, and its count follows it. In each half the names
  stand by their count, the largest first, and names with the same count in the order
  of the alphabet. "Found by" counts every finding, rejected ones included. "Counts
  against" counts the findings that count against that name.
- **A withdrawn finding is counted nowhere:** the answer's `findings` does not have it.
- **"rejected" is the last of the first half,** as a muted word and no mark, with the
  count of the rejected findings. With no rejected finding it is left out. With rejected
  findings only, the half reads "Counts against: rejected 2."
- **The rework line follows the tally,** worded as before. With no findings the section
  reads "No findings.", then the rework line, as before.
- **The table's columns:** "#" for the finding's number, What was wrong, Counts
  against, Found by, When.
- **Counts against and Found by are marks for who.** The model and effort of the side
  are no longer beside the name. They are shown under the pointer: "claude-opus-5-5,
  medium", or "claude-opus-5-5" with no effort, with ", mixed" after it when the side is
  mixed. A side with no model has nothing under the pointer.
- **A rejected finding** reads "rejected" in Counts against, as a muted word and no
  mark.

*Time*

- **The first line is as before:** "Working time: 15 min. Waiting: 12 s. Elapsed: 32
  min.", with "no data" by the rule from before.
- **Then a bar, then the table of claims:** Held by, From, To, For. Held by is such as
  "session 10". The rest is as before, and the table has no heading of its own.
- **A work item that was never claimed** reads "Never claimed." in place of the first
  line, as before, and has no bar and no table. "No claims." is gone.
- **The bar** runs from when the work item was created, the `at` of the first event of
  `history`, to when it was finished, the `at` of its `item-finished` event. For a work
  item that is not finished it runs to the time of the answer.
- **Each claim is a filled stretch of the bar,** in green, from its `beganAt` to its
  `endedAt`, or to the time of the answer when it is still held. Where it starts and how
  wide it is are written as percentages of the bar's length, each rounded to the
  nearest of two decimals. A width that is then under 0.5 is written as 0.50, so that a
  short claim can be seen. When the start and the width then add up to more than 100,
  the start is moved back until they add up to 100. The session, such as "session 10",
  is shown under the pointer.
- **Under the bar is a muted line:** at its left the clock time of the bar's start and
  "created"; at its right "finished" and the clock time of the bar's end, or "now" and
  that time for a work item that is not finished.
- **The bar is for the eye only.** It is hidden from a screen reader, with
  `aria-hidden="true"`, and the table says the same.
- **A bar whose start and end are one moment** is left out, with its line.

*Cost*

- **The columns:** Run, Session, Model and effort, Tokens, Money (estimate), Share,
  Working time.
- **Run is a mark for who:** "main", the sub-agent's type, or "sub-agent" while the type
  is not known.
- **Share is the run's money as a part of the total money,** in whole percent, rounded
  to the nearest, and a half upward. It is counted from the money as the answer has it,
  not from the figures of two decimals. The cell has a bar filled that far, in the
  colour of the run's mark, then the figure, such as "37%". The shares need not add up
  to 100. The cell stands left, bar first: it is the one figure of the page that does
  not stand right.
- **A half is a half as a human reads it:** a share of 28.5 is 29, also when the
  machine's arithmetic makes it a hair less.
- **A run of several models has one share,** for the run.
- **When the total money is zero,** every Share is empty. The row of the total has no
  share.
- **The rest is as before:** the lines inside a row, the row of the total, and "no
  data" or "never claimed" in place of the table.

*History*

- **The lines are made as before.** Then lines that follow one another, of the same who
  and the same sentence, become one row, when the sentence is one of these:

  | One | Several |
  | --- | --- |
  | "added a note" | "added 3 notes" |
  | "recorded a finding" | "recorded 10 findings" |
  | "rejected a finding" | "rejected 2 findings" |
  | "withdrew a finding" | "withdrew 2 findings" |

- **Such a row** has the clock time of the first line, who, and the sentence for
  several with the count of the lines. Then, muted, "until" and the clock time of the
  last line. When the two clock times read the same, "until" and its time are left out.
- **Any other sentence is never folded,** however often it follows itself.
- **The texts are not lost:** each note and each finding is in its own section, with
  its time.
- **The heading of History has no count:** its rows are fewer than its events.

*The marks for who*

- **They are used on the Item page only,** in Findings and in Cost. The other pages name
  a session's runs and a finding's sides as before.

*Widths*

- **A text is at most 46rem wide,** as before. A card of the description that stands
  alone, and a card of a note, keep to that.
- **The tables of claims and of History are as wide as what they hold,** not as the
  page.
