# Design: the pages

Status: agreed on 2026-12-04. The sixth page, Activity, was added and agreed on
2026-12-05.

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

**Defects**

One row for each defect: title, status, when it was found, its cause item or "unknown",
the model and effort of the cause, how long it lived, and how long it took to fix.

**Trends**

Three simple charts, one bar per week: tokens, time (working and waiting), and defects
found.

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
| Sessions | Each live session: which agent, the item it holds and for how long, its last sign of life, and its tokens so far. Sessions found dead since the last handoff. |
| Runs | Under each live session, its runs: the main agent and each sub-agent. For each one: type, model and effort, when it started, whether it is still running or when it finished, when its last report came, its last tool run, and its tokens so far. |
| Feed | The last 50 things that happened, newest first, each with its time and its session. Until AP-58, commits and pushes on the pages, builds their lines, the commits and the pushes among the 50 are left out, so the feed can show fewer. Added on 2026-12-05, with AP-64. |

**What the feed lists**

- a session took the lead, handed off, was found dead, or came back;
- an item was created, claimed, released, finished or edited, or got a note;
- a finding was recorded, rejected or withdrawn;
- a slice was created or edited, the slices were put in order, or a work item was placed
  in a slice, moved or taken out. Added on 2026-12-05, with AP-50 and AP-51: [epics and slices](epics-and-slices.md) has the sentences;
- a defect was filed, or its cause was recorded;
- a sub-agent started or finished.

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
  demand.
- **A run's model and effort** come from its usage. A run that used several lists each.
- **A run with no report reads "no data".**
- **Links to items and sessions** come with the pages they point to, in slice 3.

**Settled while building the Item page**

Settled on 2026-12-05, with AP-21. The Item page is the first page of one thing, and the
first that does not update itself.

- **Its address** is `/projects/{project}/items/{item}`. A work item that does not exist,
  or that is of another project, gets a page that says so, with 404.
- **It says when it was loaded,** under the title, from the `asOf` of the answer:
  "As of 14:03:22. Reload to see it as it is now."
- **The sections, in this order:** the head, Notes, Findings, Claims, Time, Cost, Cause,
  Defects caused, History. Cause is on a defect only. Every other section is always
  there, and one with nothing in it says so in one line, such as "No notes."
- **The head** is the id and the title, then the kind and the status, then the
  description. The description and the text of a note keep their line breaks. An empty
  description reads "No description."
- **Who** did something is "session 6", or "an API caller".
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
- **The sections, in this order:** Now, Last handoff, Started, Open, Recently done,
  Recent sessions. Each is always there, and one with nothing in it says so in one line.
  Since AP-52 a section "Slices" comes after Last handoff, and the open work is listed
  under its slice.
- **Search is left out** until the `search` address is built, with S4-01. The page does
  not name it.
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
  | A work item's status | open grey `#b4bfcc`, started amber `#ffc857`, done green `#7ee787` |
  | A slice's state | open grey, under way blue, to be checked amber, done green. "Done" comes with closing a slice. |
  | How a session ended | live green, handed off grey, found dead red |

- **A mark is used wherever a page shows one of these four** beside the thing it belongs
  to: in a table's cell, and in the head of the Item page and of the Slice page. Inside
  a sentence, such as in the feed, the word stays plain.
- **A table's rows** light up under the pointer. Figures stand right.

*On the Project page*

Each section shows what it showed before. Only the form changes.

- **The head** has the counts as three figures side by side, each a large number over
  its word, in the colour of that status: "26 open", "2 started", "37 done".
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
- **Started** is a table: Id, Kind, Title, Held by, Slice. Held by is "session 7" or
  "not held". Slice is "slice 3", linked, or empty.
- **Open** keeps its groups by slice and their headings. Each group is a table: Id, Kind,
  Title.
- **Recently done** is a table: Id, Kind, Title, Done at, Slice.
- **Recent sessions** keeps its table. How it ended starts with its mark, and the time
  follows with no comma: the mark "found dead", then "last seen at 13:23:06".
- **A link to a slice in a row has the slice's title** as the text shown under the
  pointer.
- **A section with nothing in it** says so in one line, as before.

**Titles in the feed**

Settled on 2026-12-05, with AP-67, at the human's word: a line such as "claimed AP-63"
tells a human nothing.

- **In the Activity page's feed, a work item's title follows its id** wherever a sentence
  names a work item with a link. The title is in round brackets and muted, after the
  link: "claimed AP-63 (The portal records a repository's commits)".
- **A sentence that names two work items** has both titles: "recorded AP-1 (…) as the
  cause of AP-3 (…)".
- **The title is the one the work item has now,** from the entry's `itemTitle` and
  `causeTitle`.
- **The histories on a work item's page and on a slice's page stay as they are.** Their
  entries hold no titles, and a sentence written from an entry with no title has no
  brackets.

**The Activity page at a glance**

Settled on 2026-12-05, with AP-68. The human chose four changes out of six that the lead
proposed: every line looked the same, a title was repeated on each line, and the table of
runs listed every sub-agent a session ever started.

*Lines grouped by work item*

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
  | Anything else: a work item created, released, edited, placed or given a note, a slice created or edited, the slices put in order | change | grey |

*Runs*

- **Under a session, the runs that are running are listed as before,** and each has the
  mark "running", green, in the column "Running or finished".
- **The finished runs are folded** under one line with their count, such as "9 finished
  runs" or "1 finished run", and open at a click as the same table. With none, there is
  no fold.
- **A fold that the human opened stays open** when the page updates itself.

*One line for a sub-agent*

- **A sub-agent that has finished has one line,** at the time it finished: "the reviewer
  sub-agent ran for 43 s", or "ran for 1 min", by the rule for a length of time on every
  page. Its line for the start is no longer in the feed. When its start is not known,
  the line reads "the reviewer sub-agent finished", as before.
- **A sub-agent that is still running** keeps its line for the start.
- **The feed's 50 lines are counted after this,** so a finished sub-agent takes one of
  them, not two.
