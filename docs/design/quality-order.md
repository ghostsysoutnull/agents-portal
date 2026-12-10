# The Quality page in the order of a reader's questions

Design part 21. Agreed on 2026-12-09, with AP-282, on a sample the human judged in two
steps: [the Quality page in its new order](samples/quality-tables-look.html). Not built
yet. "The work items" below has the two that build it.

The sample has the look, and its figures are this build's own. What it cannot show is
here: where each figure comes from, what an empty case reads, the order of the rows, and
the words that must be exact.

## Why

The review of the Quality page, AP-280, read the page as the portal drew it on this
build's record on 2026-12-09. It was 19,474 px long in a window of
1,440 px. What it found:

- **Three subjects were interleaved.** The sections ran cost, cost, faults, faults,
  faults, way of working, faults, time. Defects stood 7,485 px below the other sections
  on faults, under Retrospectives.
- **Trends was last,** though it is the one picture of how the figures move.
- **Full lists stood between summaries.** Faults by work item had 166 rows and Defects
  48, and neither said first how many were open or which work item caused the most.
- **Retrospectives was a page inside the page:** four tables that ignore the period.
- **The head made the sizes large and the quality small.** The share caught in review,
  the time on fixing defects and the rework were sentences in a list.
- **Rows were cut too fine and ordered by name or by time.** By kind had no total for a
  kind. In Agents, 11 of 23 rows were under 1% of the money and of the working time.
- **The figure to compare was the small one:** in By kind, "per item" stood muted under
  the total.
- **No section said what it counts,** and no section could be jumped to.

## What changes, in short

- The head shows five large figures of quality, and the sizes on one line under them.
- A row of links to the sections follows the head and stays at the top of the window.
- The sections stand under three headings: "Over time", "What it costs" and "What went
  wrong".
- Each table has its largest rows first. The two long lists show ten rows, with a link
  to the rest, and Defects opens with its counts.
- By kind has a total row for each kind and the figure per item first. Agents folds its
  rows under 1%.
- Each section opens with a line that says what it counts.
- Retrospectives leaves the page for a page of its own, "Retrospectives", in the row of
  links to the pages.

Nothing changes in the record or in what the API answers. The Quality page is made from
`GET /projects/{project}/totals` alone again, as before AP-128: it no longer reads
`retrospectives` and `retrospectives/periods`. The new page reads those two.

Where this doc says nothing, [the pages](pages.md), "The Quality page, exactly", holds:
the address, the period and its switch, the tab's title, how money, a length, a count
and a percentage are written, and each table's columns and empty line.

## The head

The page's head and the line "Quality" with the period's switch stay as they are. The
seven figures and the five lines under them are replaced by what follows.

**Five large figures,** in this order. Each has a large number, its words, muted, and
under them one line in the colour of text.

| Number | Words | Line under them |
| --- | --- | --- |
| The share caught, as the line "Caught in review" has it today | "caught in review" | "1,428 faults caught, 48 defects found", with "1 fault caught" and "1 defect found" for one |
| `defectsFound` | "defects found", or "defect found" for one | "15 open": the entries of `defects` whose status is not `done`. "none open" for 0 |
| The share of the line "Fixing defects" today | "of the working time fixing defects" | "5 h 17 min on 33 defects": `time.defectWorkingMs` and `defectsWorkedOn`, with "1 defect" for one |
| The money of `rework` | "rework, at least (estimate)" | "4 h 9 min of working time": the working time of `rework` |
| The money of `usage` over `itemsDone`, written as money | "for each work item done (estimate)" | "$1,537.55 on 239 work items": the money of `usage` and `itemsDone`, with "1 work item" for one |

- **A figure that cannot be counted is a dash,** "–", muted, and its line says why, in
  the words the lines have today: "nothing found yet" with no fault and no defect, "no
  working time on work items" when the share of fixing has nothing to divide by, "none
  recorded" with no usage and no working time of rework, and "no work item done" with
  `itemsDone` of 0. The figure of defects found is never a dash: 0 is a count.
- **The third figure says its base under the pointer:** "Of the working time on work
  items. Time not assigned to a work item is left out."
- **The fourth figure has the tokens of the rework under the pointer,** such as
  "163,596,561 tokens". The head no longer writes them.
- **The fifth figure is new.** It divides the whole cost, with what is not assigned to a
  work item, by the work items done. Its line shows both, as "Every rate shows its
  count" asks.
- **No number here has a colour of its own,** as today.

**The sizes, on one line in a frame,** after the label "In all": the tokens, with their
kinds under the pointer as today, and "tokens"; the money of `usage` and "cost
(estimate)"; the working time and "working time"; the waiting and "waiting"; `itemsDone`
and "work items done"; `faultsCaught` and "faults caught". Each number is in semi-bold
and its words are muted, with "work item done" and "fault caught" for one. A figure of
nothing is written as it is, as today.

**Under it, one muted line in small type:** "Not assigned to a work item: " and "The
portal's own share: ", each with the text and the full stop its line has today, in that
order.

## The row of links to the sections

A `nav` with the label "On this page" follows the head. It stays at the top of the
window while the page scrolls.

- **Its links, in this order:** "Over time"; a thin upright line; "What it costs", "By
  kind of work, model and effort", "Agents"; a thin upright line; "What went wrong",
  "Faults caught", "Finders", "Defects", "Faults by work item".
- **The three headings' links are in semi-bold.** Each link leads to its heading or its
  section on the page.
- **Each heading and each section has an id for it,** its name in lower case with every
  run of other characters as one hyphen: `over-time`, `what-it-costs`,
  `by-kind-of-work-model-and-effort`, `agents`, `what-went-wrong`, `faults-caught`,
  `finders`, `defects` and `faults-by-work-item`. So a section can be linked to from
  elsewhere, with the period: `/projects/AP/totals?days=7#defects`.
- **A link's target is not hidden under the row:** the page leaves the row's height
  free above it.
- **Trends has no link of its own:** it is the one section under "Over time".

## The three headings and their sections

Each heading stands at the left, larger than a section's own, with one muted sentence
under it. The sections keep their look.

| Heading | Its sentence | Its sections, in this order |
| --- | --- | --- |
| Over time | "How the figures move from week to week. Each bar is one week, named by its Monday." | Trends |
| What it costs | "Tokens, money and time, by kind of work and by agent." | By kind of work, model and effort; Agents |
| What went wrong | "The faults caught while a work item was worked on, and the defects found after it was done." | Faults caught; Finders; Defects; Faults by work item |

**Each section but Trends opens with one muted line that says what it counts.** It is
always there, also over a section with no row.

| Section | Its line |
| --- | --- |
| By kind of work, model and effort | "The work items done in the period, each under its kind and under the model and effort of its main agent. Defects caused are the defects whose cause is a work item of the row." |
| Agents | "What each agent spent in the period. A row of main is a session's own agent, and every other row is a kind of sub-agent that a session started." |
| Faults caught | "A fault caught is one found in a work item while it was worked on, by a review, a check or the human. A row is the agent whose work the faults were in, and its bar says who found them." |
| Finders | "The same faults, by who found them. A finding rejected is a report that was checked and found not real, and one for later is true and about other work." |
| Defects | "A defect is a fault found in work that was done. Lived is the time from when its cause was done to when the defect was found, and Found to done the time from then until its fix was done." |
| Faults by work item | "The faults caught in each work item, under the agent they count against." |

## The order of the rows

The page puts the rows of five tables in an order of its own. The answer's order does
not change. Two rows with the same figure keep the answer's order.

| Table | The page's order |
| --- | --- |
| Agents | By money, the most first. |
| Faults caught | By faults caught, the most first. |
| Finders | By faults caught, the most first. |
| Defects | The defects that are not done first, then the done ones. Within each, by when they were found, the latest first. |
| Faults by work item | By the faults caught in the work item, all its columns added up, the most first. |

- **This is the order that sorting calls the page's own:** a third click on a column's
  title goes back to it. [The pages](pages.md), "Sorting the Quality page's tables,
  since AP-147", has the rest.
- **By kind of work has an order of its own,** below. Trends and its table "Each week"
  stay oldest first.

## The two long lists

Faults by work item and Defects show their first ten rows when they have more than ten.

- **Under the table stands a link:** "Show all 166 work items", or "Show all 48
  defects", with the count of the table's rows. A click shows every row, and the link
  then reads "Show the first 10 only". A click on that shows ten again.
- **The ten are the first ten of the order the table is in.** After a sort by a column
  they are the first ten of that order.
- **A table of ten rows or fewer has no link.**
- **Nothing is kept:** a reload, or another period, shows ten again.
- **It needs a script, as sorting does.** Without the script every row shows and there
  is no link.
- **Faults by work item, with more than ten rows, has a line above its table:** "The 10
  work items with the most faults caught, of 166." It is of the page's own order, and
  stays as it is while a reader has the table sorted by a column: the lit column says so.

**Defects opens with its counts,** above its table, when it has a row:

- **One line:** "48 defects found: 15 open and 33 done." with "1 defect found" for one.
  Open are the entries whose status is not `done`, as in the head.
- **When a defect has no cause,** the line goes on: "17 have no cause known.", or "1 has
  no cause known."
- **When a defect has a cause,** the line ends "The work items that caused the most:",
  and a list follows of up to three causes, those with the most defects first, and of
  two with as many the one with the lower number in its id first. An entry reads "3
  defects: ", or "1 defect: ", then the cause's id, linked to its Item page, a space and
  its title, as the column Cause writes it.
- **Then one muted line:** "The open ones first, then the newest."

## By kind of work, model and effort

- **The figure per item stands first.** In Tokens, Money, Working time and Defects
  caused, a cell has the average, and under it, muted, the total and " in all":
  "$9.16" over "$604.52 in all". The averages are counted and written as today. A cell
  that reads "no data" today still does, alone.
- **The columns' titles say so:** "Kind", "Model and effort", "Items done", "Tokens per
  item", "Money per item (estimate)", "Working time per item", "Elapsed per item" and
  "Defects caused per item".
- **Sorting follows the figure per item** in those columns. "no data" goes last, as
  today.
- **Each kind starts with a total row,** in semi-bold on a lighter ground, also a kind
  with one row. Its cells:

  | Column | What it holds |
  | --- | --- |
  | Kind | The kind's mark. |
  | Model and effort | "every model". Under it, muted, "5 with no data": the `itemsDone` of the kind's rows whose tokens are 0. Left out when that is 0. |
  | Items done | The `itemsDone` of the kind's rows, added up. |
  | Tokens per item | The tokens of the kind's rows over the `itemsDone` of its rows with tokens, and under it the tokens "in all". |
  | Money per item (estimate) | The money, counted the same way. |
  | Working time per item | The working time of the kind's rows over the `itemsDone` of its rows with a working time above 0, and under it the working time "in all". |
  | Elapsed per item | The `elapsedMs` of the kind's rows over their `itemsDone`. |
  | Defects caused per item | The `defectsCaused` of the kind's rows over their `itemsDone`, with two decimals, and under it the count "in all". |

- **A total row counts its average only over the work items with data,** so that
  missing data is not taken for zero, and says how many have none. With no row with
  data, Tokens, Money and Working time read "no data", muted, alone.
- **A total row has no line of "mixed".** The rows under it keep theirs.
- **The order:** the kinds as the answer has them. Under a kind's total row, its rows in
  the answer's order, those that read "no data" in Model and effort after the others.
- **A total row sorts as any row** when a reader sorts by a column, and is not kept at
  the bottom.

## Agents

- **A row is small when both its shares read "under 1%", "0%" or nothing.** One share
  that reads "1%" or more keeps a row in view.
- **Small rows are folded away when there is one or more.** Under the table stands a
  link: "Show the 11 rows under 1% of the money and of the working time, $12.87
  (estimate) in all", with "the 1 row" for one. The money is that of the small rows,
  added up.
- **A click shows them,** each in its place in the table's order, and the link then
  reads "Hide the rows under 1%". A click on that folds them away again.
- **A sort by a column leaves them folded.** Nothing is kept across a reload. Without
  the script every row shows and there is no link.
- **The sample's link has no "(estimate)".** It is added here, since every sum of money
  on a page is marked as an estimate.

## The Retrospectives page

The section "Retrospectives" leaves the Quality page, whole, for a page of its own.

- **Its address** is `/projects/{project}/retrospectives`: the REST address without
  `/api`, as every page's is. It takes nothing after a `?`.
- **It is made from** `GET /projects/{project}/retrospectives` and
  `GET /projects/{project}/retrospectives/periods`, the two reads the Quality page made
  for the section.
- **A project that does not exist** gets the page that the Project page gives for one,
  with 404.
- **The tab's title** is the project's key and "Retrospectives", such as "AP
  Retrospectives".
- **The head** is that of the Quality page: the row of links, the project's name and
  key, " / Retrospectives", and when the page was loaded. It has no period and no
  switch.
- **Under the head stands everything the section holds today,** in the same order and
  the same words, in one panel headed "Retrospectives": the line that says whether a
  retrospective is due or under way, the table of the retrospectives, "Work after each retrospective",
  "Suggestions" and "Kinds of fault". [The retrospective](retrospective.md) has their
  rules.
- **One line goes:** "Over everything, whatever the period shown above." The page has
  no period.
- **Its tables sort** as they did on the Quality page.
- **The page is wide,** as the Quality page is.
- **The row of links to the pages gains "Retrospectives",** between "Quality" and
  "Worktrees", on every page of a project. It leads to the page's address, and is
  marked on this page. The page of one retrospective still marks none.
- **The page of pages and API lists it,** among the pages: "The project's
  retrospectives: whether one is due, each one, the work after each, the suggestions
  and the kinds of fault." The Quality page's line there loses "and the retrospectives".
- **No link into the section breaks:** no page links to the section today. The pages
  that link to the Quality page link to the page as a whole.

## What changes in the other docs when it is built

- **[The pages](pages.md):** "3. Quality" and "The Quality page, exactly", which name
  the seven figures, the five lines, the eight sections and their order, and say that
  each table is in the answer's order; "By kind of work, model and effort", for the
  cells and the titles; "The row of links (AP-242)", for the new link and the table of
  which page marks what; "Sorting the Quality page's tables", for the page's own order
  and the new page's tables.
- **[The retrospective](retrospective.md):** "Where it is shown", whose two rows of the
  Quality page become rows of the Retrospectives page, and whose line "the page ranks
  nothing" still holds for that page; the blocks of AP-128, AP-142, AP-250 and AP-251,
  where they say the Quality page reads the two addresses and holds the section; and
  "The Retrospective page (AP-154)", where it says "as the Quality page shows them".
- **[The API](api-and-mcp.md):** nothing in the answers. A line that says the Quality
  page reads `retrospectives` names the new page.
- **`CLAUDE.md`:** the row of the pages' design names the new page.

## Left out

- **The look of the Retrospectives page.** It is the section as it stands, moved. Its
  own length, 7,485 px on this build's record, and its table of suggestions, whose
  cells Before and After wrap to ten lines, are for a sample of their own.
- **The public site's picture of the Quality page.** It shows the page as it was.
  [The public site](public-site.md) has how a picture is taken again.
- **A figure against the period before,** such as the cost per work item of the last 7
  days against the 7 before: the answer has no such figure.
- **Faults caught and Finders as one table.**

## The work items

Two, made on the portal on 2026-12-09. The first can be built alone. The second is
easier after the first, since the first takes a section out of the page.

1. **Retrospectives on a page of its own,** AP-285: the page, its link in the row of
   links, its line on the page of pages and API, and the Quality page without the
   section.
2. **The Quality page in its new order,** AP-286: the head, the row of links to the
   sections, the three headings, the order of the rows, the two long lists, By kind of
   work with its totals, Agents with its fold, and the line that opens each section.
