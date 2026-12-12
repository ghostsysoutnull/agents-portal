# Design: the pages

Status: agreed on 2026-12-04. The sixth page, Activity, was added and agreed on
2026-12-05. The look of the Item page was agreed on 2026-12-05, with AP-73.

Part 5 of the design, and the last. It says which pages the first version has and what
each one shows. It does not say how they look; that is decided when building. It builds
on [the records](records.md), [capture](capture.md) and
[the API and MCP surface](api-and-mcp.md).

## Rules for every page

- **Pages only show.** Nothing is created or changed from a page. Since AP-106 there is
  one exception: the switch for Telegram on the Activity page. Since AP-119 there is a
  second: a click on an option answers an agent's question on the Activity page.
  [Telegram](telegram.md), "The switch on the Activity page (AP-106)", has its rules.
  Since AP-229 there is a third: the Worktrees page's buttons make a worktree, bring
  one up to date and remove one. [Worktrees](worktrees.md), "The Worktrees page", has
  their rules.
- **Pages read from the REST API.** A page shows nothing that the API does not return.
  Since AP-244 there is one exception: the page for an address that is not there reads
  no address, and shows the line the door makes for it. "The page for an address that
  is not there (AP-244)" below has it.
- **As of loading.** A page shows the state at the moment it was loaded, and says when
  that was. Reloading refreshes it. The Activity page is the one exception: it updates
  itself. Since AP-298 the Activity page of all projects is the second. Since AP-288 a help page does not say when it was loaded: it shows nothing of
  the record.
- **Estimates are marked.** Money and the portal's overhead are estimates and are shown as
  such.
- **Missing data is not zero.** A stretch without telemetry reads "no data".
- **Every rate shows its count.** A number such as defects per item is shown next to the
  number of items behind it, so a human can see how thin the evidence is.
- **Everything links.** Each item, session and project named on a page links to its own
  page.
- **A session is written with its name,** since AP-181, such as
  `session 44 "session names"`: [session names](session-names.md), "The pages write a
  session with its name (AP-181)", has the places and the few that keep the number
  alone.
- **A path in a text leads to its file on GitHub,** since AP-138: "A path in a text
  (AP-138)" below has the rules.
- **Every page has a row of links to the other pages,** since AP-242: "The row of links
  (AP-242)" below has the rules.

## A path in a text (AP-138)

Added on 2026-12-07, with AP-138. A path such as `docs/design/telegram.md` in a text an
agent wrote is a link to that file on GitHub, so that a human gets from a work item to
the doc it points to in one click.

**Which texts.** Every place that shows one of these texts by the rules of
[the texts](texts.md):

- the Item page: the work item's description, and each of its notes, the closing note
  among them (`src/pages/item-texts.ts`, `src/pages/notes-section.ts`);
- the Slice and the Epic page: the description (`src/pages/group-view.ts`);
- the Item page: the text of each finding (`src/pages/findings-section.ts`), since a
  reviewer's finding often names a file;
- the Project page: the last handoff's done, left and learned
  (`src/pages/last-handoff-section.ts`).

A slice's closing note takes the rule too, once the Slice page shows it.

Left out, each with its reason: titles, which are in a human's words; suggestions and
the feed's lines, which are read on the Quality and the Activity page, whose answers do
not carry the repository's address; the excerpts of a search, which can cut a path in
two; and a commit's message, whose ids are linked by its own rule.

**What a path is.** Read on each line of the text by itself:

- parts of letters, digits, `.`, `_` and `-`, joined by `/`, with at least two parts, so
  at least one `/`; no part is empty, `.` or `..`;
- the last part ends in a `.` and an extension: a letter, then letters and digits;
- the first part holds no `.`, except as its first character, as in `.claude`. So
  `github.com/o/r/x.md` and `example.com/index.html` are not paths;
- a letter is one of `A` to `Z` and `a` to `z`, and a digit one of `0` to `9`, as in
  the names of an owner and a repository on GitHub;
- the character directly before it, when there is one, is none of a letter, a digit,
  `/`, `.`, `_`, `-`, `~`, `:`, `@`, `$`, `=`, `?`, `#`, `&` and `%`. So no path is
  found inside a web address or its query, a REST address such as `/api/projects/AP`,
  a home folder such as `~/.cache/x.json`, or a variable such as `$HOME/.nvm/nvm.sh`;
- the character directly after it, when there is one, is none of a letter, a digit, `/`,
  `_` and `-`. A `.` directly after it ends a sentence, and is not part of the path:
  the path is the longest run that meets the rules above.

Linked: `docs/design/pages.md`, `.claude/agents/developer.md`, and `src/pages/x.ts` in
`src/pages/x.ts:12`. Not linked: `CLAUDE.md`, which has no `/`; `docs/design/samples`,
a folder, which has no extension; `src/pages/*.ts`; `and/or`; `AP-48/AP-49`; `./docs/x.md` and `../x/y.md`, which
point from a place the text does not have. Linked, and leading to a file not found:
words such as `Hono/Node.js`, which meet every rule above.

**Where it leads.** `{web}/blob/HEAD/{path}`, with the path as written. GitHub shows the
file on the repository's default branch at `HEAD`: tried on 2026-12-07 on a public
repository, a file answered 200 and a folder was sent on to its tree. `{web}` is the
web address of the project's remote named `origin` when the portal has that remote,
otherwise of its first remote by name, as the remotes of
[commits and pushes](commits-and-pushes.md) are ordered. With no remote on GitHub,
nothing is linked and the path is text. A path to a file the repository does not have
leads to GitHub's page for a file not found: the portal does not know the repository's
files. The default branch is the file as it is now: a file added by a work item is not
found until it is pushed there, and a doc changed since the text was written shows
its newer words.

**How it is shown.** The link's text is the path as written, with `rel="noreferrer"`, as
a commit's link has. A path inside a code span is linked inside the code. In a handoff,
where backticks are shown as they are, the path is linked all the same.

**The answers.** `GET /projects/{project}`, `GET /projects/{project}/items/{item}`,
`GET /projects/{project}/slices/{slice}` and `GET /projects/{project}/epics/{epic}` gain
`repositoryWeb`: the `{web}` above, left out when the portal has no remote on GitHub. It
is worked out from the project's `remote-recorded` events alone: each of the four
answers makes one more pass over the project's events, which are in memory, and builds
no commits or branches for it. The lead measures the four answers on a copy of the real
record before the commit. A page links only when `repositoryWeb` is of the form the repository address checks,
`https://github.com/`, an owner, `/` and a repository, as a commit's link leaves the
portal for GitHub alone.

## The row of links (AP-242)

Added on 2026-12-09, with AP-242, on a sample the human agreed:
[the row of links](samples/links-row-look.html). Every page has a row of links to the
other pages, at the top of its head, so that any page is one click from any other. Until
then a page's one way out was the project's name in its head, and no page linked to the
Projects page: [the review of the addresses](addresses-review.md) has what was found.
The sample has the look. What it cannot show is here.

- **The links, in this order:** "All projects", to `/`. Since AP-301, on every page,
  "Activity of all projects", to `/activity`, with nothing after a `?`. Then, on a page
  of a project, a
  thin upright line and "Project", "Activity", "Quality" and "Worktrees", to the
  project's page and to its `/activity`, `/totals` and `/worktrees`. Each of these five
  addresses is written with nothing after a `?`.
- **"Pages and API" is the row's last link, at its right end, on every page,** since
  AP-243. On a page of a project it leads to `/api?project=` and the project's key, so
  that the links of that page open that project's answers. On a page of no project it
  leads to `/api`.
- **"About ↗" comes after it, the row's very last link, on every page,** since AP-271, on
  a sample the human agreed: [the link to the public site](samples/public-site-link-look.html).
  It leads to the public site, `https://ghostsysoutnull.github.io/agents-portal/`, in a
  new tab, and is never marked. It is the one place a page leaves the portal for other
  than a repository on GitHub. "Pages and API" stays at the row's right end, with "About ↗"
  after it.
- **"Help" stands between "Pages and API" and "About ↗", on every page,** since AP-288:
  [help pages](help-pages.md), "The link "Help"". It leads to `/help`, on a page of a
  project too. The three stand together at the row's right end.
- **A page of no project has "All projects" and "Pages and API", and since AP-301
  "Activity of all projects" between them, and nothing else:** the Projects page, the page of pages and API whatever project it has chosen,
  the page that says a project does not exist, and since AP-244 the page for an address
  that is not there. Until AP-243 it had "All projects"
  alone.
- **The link that is the page itself is marked, and is no link.** It carries
  `aria-current="page"`. Which one:

  | Page | Marked |
  | --- | --- |
  | Projects | All projects |
  | Activity of all projects, whatever its `minutes` and `models`, since AP-301 | Activity of all projects |
  | Project, with a search or without | Project |
  | Activity, whatever its `minutes` and `models` | Activity |
  | Quality, whatever its `days` | Quality |
  | Worktrees | Worktrees |
  | Pages and API, with no `project` or with the key of a project | Pages and API |
  | A help page, since AP-288 | Help |
  | Item, Slice, Epic, Session, Retrospective, and since AP-245 Sessions | None |
  | A page that says a project, a thing of a project or a period does not exist | None |

- **The row is the first thing in the head,** across its whole width, so it stays at the
  top of the window as the head does. It is a `nav` with the label "Pages".
- **The row stands in the same place on every page,** since AP-268, on a sample the human
  agreed: [the row kept in place](samples/row-of-links-in-place-look.html). A page of
  about 72rem stays centred as before, and its row alone reaches out to the 86rem of the
  wide pages, so both its ends stand where they do there. Since AP-272 the Activity page
  is a wide page too, and only the pages that say a thing does not exist are of 72rem. The window
  keeps room for its scrollbar whether the page scrolls or not.
- **A page with no head gets one that holds the row alone,** above what the page has
  now: the pages that say a project, a thing of a project or a period does not exist,
  and since AP-244 the page for an address that is not there.
  The page of a thing or a period that does not exist is of a project, and has the whole
  row.
- **A period that is none is refused before the project is read,** as "The Quality page,
  exactly" has it. So for a project that does not exist that page has the whole row too,
  and each of its links leads to the page that says the project does not exist. Its
  links to the three periods did so before.
- **The Project page's head loses its three links,** Activity, Quality and Worktrees: the
  row has them. The rows of the Projects page keep theirs, under each project.

## The page of pages and API (AP-243)

Added on 2026-12-09, with AP-243, on a sample the human agreed:
[the page of pages and API](samples/pages-and-api-look.html). One page lists every page
and every address the portal answers at, each with a line that says what it does. Until
then no list of the pages existed, and the addresses of the API were spread over twelve
design docs, which also name addresses the code does not have yet:
[the review of the addresses](addresses-review.md) has what was found. The sample has
the look. What it cannot show is here.

The sample takes the place of two things the review's change 2 said. The link to the
page is in the row of links, not at the foot of every page. And a row does not say who
calls its address: no test could hold that true, so it would fall behind.

**The address `GET /addresses`**

The page reads it. It needs no project, and answers on a portal with none.

- **It is made, at the moment of the answer, from the app's own table of routes:** every
  route whose method is `GET` or `POST`, as the running app has them, the pages and this
  address among them. Read on 2026-12-09 from the app that `assembleApp` builds, before
  this work item added its two: 78 such
  routes, no two with the same method and path, and 5 of the method `ALL`, which are not
  addresses: the four that stand before the addresses, which are the log at the door,
  the door's two checks and the recorder of signs of life, and the refusal of every
  other method at `/mcp/{project}`.
- **A method and a path are in the answer once,** also when the table of routes has them
  more than once, as it does for an address with a step of its own before it.
- **An address that answers every method is not listed.** There is none today but that
  refusal. Nor is a path with a pattern or a wildcard in it: there is none today, and
  the session that adds one settles how it is written. Every other route of `GET` or
  `POST` is listed, whatever characters its path holds.
- **Each route is joined, by its method and its path as the code has it,** with
  `:project`, **with its line in the code:** one table of lines, in one file. The
  address is handed its table when it is built, so that a test can hand it one with a
  line missing. A line has the part of the answer the address belongs
  in, its text, for a page its name, for an address of the API its group, and, for an
  address that refuses a call without a query, that query's name.
- **A route with no line is still in the answer,** in `noLine`. So the list is whole even
  when a line is missing. **A line with no route is not in the answer.**
- **A test holds the two together:** it fails for a route with no line, and for a line
  with no route, and says which. It is how a session that adds an address learns to
  write its line.
- **An address is written as the docs write it:** the whole path, `/api` included, with
  `{project}` where the code has `:project`. A part keeps the name the code gives it.

```json
{
  "asOf": "2026-12-09T23:14:07.000Z",
  "pages": [
    { "name": "Projects", "address": "/", "what": "Every project and how it stands." }
  ],
  "api": [
    {
      "group": "Projects",
      "addresses": [
        { "method": "GET", "address": "/api/projects", "what": "All projects." },
        { "method": "GET", "address": "/api/projects/{project}/search", "what": "…", "needsQuery": "text" }
      ]
    }
  ],
  "others": [
    { "method": "POST", "address": "/mcp/{project}", "what": "The MCP tools of a project, for an agent." }
  ],
  "noLine": [{ "method": "GET", "address": "/api/projects/{project}/new-thing" }]
}
```

- **`asOf`** is the record's clock at the moment of the answer, as in `GET /standings`.
- **The order** is the order of the table of lines: the pages, then the groups, then the
  addresses in a group. The sample has it. `noLine` is in the order of the paths as the
  answer writes them, with `{project}`, and for one path `GET` before `POST`.
- **A group none of whose lines has a route** is not in the answer.
- **`needsQuery`** is there only for an address that answers 400 without that query.
  Tried on 2026-12-09 on the running portal, before this address was the 21st: of the
  20 addresses of the API that read and need nothing but a project, or nothing, only `GET /projects/{project}/search`
  does, without `text`. A test holds it: it asks every such address, for a project that
  exists and with no query, and expects 400 from those with `needsQuery` and 200 from
  the others.
- **Since AP-288 the list has the help pages too:** "Help" and "Help page" among the
  pages, and a group "Help", the last, with the two addresses of the API.
  [Help pages](help-pages.md), "The addresses", has them.
- **The lines are the sample's,** word for word, with three changes. From the build on the
  code has them, and the sample is not kept in step.
  - `GET /api/addresses` is new, the last of the group "Projects": "Every address the
    portal answers at, with a line that says what each does."
  - `GET /api/projects/{project}/retrospectives/periods` came with AP-251 while this was
    built, and the test of the lines named it at the first run with it: "The work
    finished before the first retrospective and after each one, with its cost, time and
    faults." It stands after `since-last`.
  - `GET /api/projects/{project}/events` reads: "The event log itself, from a given time.
    Without one it is the whole log, which is large." For this build it is 19 MB.

**The page**

- **Its address is `/api`,** which answered "There is no address" until now. Like the
  Projects page it does not follow "a page's address is its REST address without
  `/api`".
- **It reads `GET /addresses` and `GET /projects`.**
- **The project the links open** is the one whose key the address has as `project`, such
  as `/api?project=AP`. With no `project`, it is the first of `GET /projects`, the
  project created first. With a key that no project has, the page is the one that says a
  project does not exist, with 404, as for every other page.
- **The key is looked up in the list of `GET /projects`.** For one that is not in it, the
  page reads `GET /projects/{project}` with that key, and shows its line of refusal, as
  the other pages do for a project that does not exist. Tried on 2026-12-09 on the
  running portal with `ZZ`, `ap`, a space, `/`, `../..`, 300 letters, `<script>` and a
  null character: each is refused with 404 and that line. An empty `project` is as none.
  The keys `.` and `..` are the two that differ: the address folds them away before the
  API sees them, so the page is the same one, with 404, and its line is that of an
  address that is not there.
- **On a portal with no project,** and no `project` in the address, the page is shown,
  the line "The links open the answers for" is left out, and an address that needs a
  project is text.
- **The head:** the row of links, with "Pages and API" marked; the heading "Pages and
  API"; a small line with the counts, taken from the answer, "11 pages, 68 addresses of
  the API and 3 more."; and on the right when the page was loaded, then "The links open
  the answers for", the project's name and its key. With `noLine` not empty, the small
  line ends ", and 2 with no line yet." With one, ", and 1 with no line yet."
- **After the counts, on the same small line, stands the link "This page as JSON",**
  since AP-260, at the human's word: it leads to `/api/addresses`, the address the page
  is made from. A dot in the muted colour stands between the counts and the link, as
  between two links elsewhere. The human asked for an address `/api.json`; it was left
  out, as a second address for the same answer.
- **The chosen project's name links to its Project page,** as a project named on any page
  does.
- **With more than one project,** the other projects follow the chosen one on that line,
  after "· or for": each one's name, a link to `/api?project=` and its key, with " · "
  between them. Here a project's name does not lead to its own page: it chooses. It is
  the one place where "everything links" does not hold for a project.
- **Three panels, as the sample has them:** "Pages", "API" and "For agents and Claude
  Code", each with its count in its heading. The API's addresses stand under a row for
  each group, with the group's count.
- **A fourth panel, "With no line yet",** only when `noLine` is not empty: the method and
  the address of each, and no text.
- **An address is a link** when its method is `GET`, it has no `needsQuery`, and its only
  part to fill is `{project}`, or it has none. The link leads to the address with the
  chosen project's key in place of `{project}`; what is written stays `{project}`. With
  no project chosen, an address with `{project}` is text.
- **The page's own row, `/api`, is no link.** It is the page.
- **An address that writes is text,** never a link and never a button that calls it: the
  pages only show. Since AP-303 it has buttons that copy, which call nothing.
- **The page does not update itself.** It says when it was loaded, as the others do.

## What each address takes (AP-303)

Added on 2026-12-12, with AP-303, on a sample the human agreed:
[what each address takes and answers](samples/pages-and-api-inputs-and-answers-look.html).
Until then a row said what an address does, and its fields were found by reading the
code. The sample has the look of three work items. AP-303 builds the fold with the
fields, the rules and the request sample, the buttons that copy, and the mark after an
address. "Its answer" and a fold on an address that takes nothing come with AP-304. A
`GET` of one thing that names a real one comes with AP-309. The filter, the jumps, the line on refusals and
the event log's link come with AP-305. What the sample cannot show is here.

**An address names what it takes where its route is added**

- **An address whose code checks a query or a body names that schema at its route,** in
  a step of its own before the address's code: the query, the body, or both. The code
  goes on checking with `readQuery` and `readBody`, as before.
- **`readQuery` and `readBody` refuse a schema that the route did not name.** It is a
  fault, answered as any fault is, with 500. So no address checks an input that it does
  not name, and the tests of each address hold it, since each calls its address.
- **An address that names a schema and never checks with it** is not caught: the reviewer
  of the diff reads each route for it, once, with this work item.
- **`GET /addresses` reads what is named from the API's own table of routes,** not from
  the whole app's. Tried on 2026-12-12 on this machine with hono 4.13.23, with a script
  that mounts an app with its own `onError` in another and reads `routes` of both: a
  mark on a step is kept in the mounted app's own table, and is lost in the table of the
  app it is mounted in, because Hono wraps each route of an app that has its own
  `onError` when it mounts it. The API has its own.
- **An address that names nothing has no `takes`.** That holds for every address
  outside the API too: the pages, and the three "For agents and Claude Code". The intake
  of telemetry names its schema as the others do, so that `readBody` goes on working
  there, and still has no `takes`: it is not in the API's table.
- **The query `session` is in no fold.** Every `GET` under a project may name
  `?session=` and a session's number, and is then a sign of life of that session. It is
  read in a step before the addresses, with no route of its own. That step checks
  without `readQuery`, and names nothing.
- **What an address takes is worked out once, at the first answer, and kept,** not at
  each answer: the schemas do not change while the portal runs. At the first answer
  every address is in the table, whichever was added last.
- **A named schema is the very one the code checks with:** the two are compared as the
  same thing, not by their fields. The check comes before the body is read, so that a
  body that is no JSON does not hide it.

**What `GET /addresses` gains**

An address that names a query or a body has `takes`, with `query`, `body` or both. Each
has its `fields`, its `rules` and its `sample`:

```json
{
  "method": "POST",
  "address": "/api/projects/{project}/items",
  "what": "Creates a work item of any kind, a defect included.",
  "takes": {
    "body": {
      "fields": [
        { "name": "kind", "fits": "one of", "values": ["feature", "defect", "task"], "needed": true },
        { "name": "title", "fits": "text, not empty", "needed": true,
          "rule": "a title is one line: write it without a line break" },
        { "name": "slice", "fits": "whole number from 1", "needed": false }
      ],
      "rules": ["a claim needs the session that claims", "a name comes with a claim"],
      "sample": { "kind": "feature", "title": "text", "slice": 1 }
    }
  }
}
```

- **The fields are read from the schema itself,** as `z.toJSONSchema` gives it for what
  comes in, in the schema's order. Tried on 2026-12-12 on zod 4.6.7 with a script on a
  copy of the schema of a new work item: it gives each field's kind, the fields that are
  needed, the values of a choice, a least length and a least number.
- **`fits` says what fits, in these words:**

  | What the schema has | `fits` |
  | --- | --- |
  | A text | `text` |
  | A text of one character at least | `text, not empty` |
  | A choice of several values | `one of`, with the values in `values` |
  | One value only | `only`, with that value in `values` |
  | A whole number above 0 | `whole number from 1` |
  | A whole number of 0 or more | `whole number from 0` |
  | Any other number | `number` |
  | A number with a least | `number from 0`, with its least |
  | True or false | `true or false` |
  | A moment | `time, such as 2026-12-12T15:05:11Z` |
  | A list | `list, each: ` and what fits an entry |
  | A list with a least | the same, and `, 1 at least` with its least |
  | A list with a most | the same, and `, 200 at most` with its most |
  | A thing with fields of its own | `object` |
  | Any of them that may also be null | the same, and `, or null` |

- **A field inside an object or a list of objects is a row of its own,** after the row
  of what holds it, named by its path: `itemsDone[].item` for the `item` of each entry
  of the list `itemsDone`, `state.branch` for a field of an object.
- **A body that is one of several shapes,** told apart by one field, as the report of
  the worktree script is by `what`: each field of any shape is listed once, in the order
  the shapes have them. The field that tells them apart is `one of` with every shape's
  value. A field that not every shape has is not needed. The part's `rules` then start
  with "which fields are needed depends on what", with that field's name. The field is
  read from the schema, which names it. A field with the same one value in every shape
  is `only` with that value. A body of several shapes that names no such field has its
  fields listed the same way, and no such rule.
- **A text with a most, or of a kind such as an email address,** has no words in the
  table. A text with a pattern is a `text`, and its `rule` says the pattern in the
  code's words, when the code gives it words.
- **A shape with no words in the table** has the word `value`. A test goes through every
  schema that has a `takes`, those of the API's own table and no other, and fails for
  one, and says which field of which address. The intake of telemetry is not among
  them: its schema has such a shape.
- **`needed`** is true for a field the schema refuses to do without. For a field inside
  an object or a list, it says whether what holds it refuses to do without it.
- **A body with no field** has an empty list of `fields` and the sample `{}`.
- **`rule`** is there for a field whose schema has a check with words of its own, such
  as a title's "a title is one line: write it without a line break": the words as the
  code has them. With several such checks, their words are joined with "; ".
- **`rules`** are the words of the checks that hold across fields, in the code's order.
  A part with none has an empty list. Tried on 2026-12-12 on zod 4.6.7, with the same
  script: a schema's `_zod.def.checks` has each check with its words, a field's pattern
  and a rule across fields alike. A check whose words cannot be read, because the code
  makes them from what came in, is left out, and the answer stays whole.
- **`sample`** has every field, each with a made value of its kind: `"text"` for a text,
  the least number that fits, `true`, the first value of a choice, the one value, a list
  with one entry, an object with every field of its own, and `"2026-01-01T00:00:00Z"`
  for a moment. Null is never made. For a body of several shapes it is the first shape.
- **In a query's sample every value is a text,** as it stands in an address: `"minutes":
  "2"`.
- **A made value that does not fit has an example in the code.** A text with a pattern,
  such as a commit's id or a folder, and a body whose rules across fields refuse the
  made one, such as a placing, which takes a slice or an epic and not both: the schema
  carries an example, and the sample uses it in place of the made value. A test holds
  it: the sample of every query and body that has a `takes` fits its own schema.
- **Since AP-304 the sample is the address's own `sample`,** not a part of `takes`:
  "What each address answers (AP-304)" below has it.
- **A sample fits its schema, and no more.** The portal may still refuse it for what the
  record holds: finishing with a cause is refused for a work item that is no defect.
  AP-304, which sends the samples to a portal, settles those.
- **`needsQuery` stays as it is.**

**The page**

- **A row stays one line.** For an address with `takes`, the row's line is what opens
  its fold: a click on the line or on the arrow in a box at its end. An address without
  `takes` has no arrow and no fold, and looks as before.
- **The tip on the line** says what the address takes, then ". Click for what it
  takes.": "Takes a body of 8 fields, 3 needed", "Takes 3 queries, none needed", "Takes
  1 query, 1 needed", "Takes a body of 1 field, none needed". The counts are of the rows
  of the table. A body with no field reads "Takes an empty body", and its fold has no
  table. With both, the two are joined with " and ": "Takes 1 query, none needed
  and a body of 2 fields, 1 needed".
- **The fold has, for a query and then for a body:** the table, with the heads "Query"
  or "Field", "What fits" and "Needed", and under "Also", the `rules`, when there are
  any. Then, once for the whole request, "Sample". No address takes both today.
- **"What fits" shows `fits`,** then each of `values` in the look of code, and under
  them the `rule` in the muted colour. "Needed" reads "yes" or "no".
- **The request sample is the method and the address,** with the chosen project's key in
  place of `{project}`, and every other part as it is written. A query's sample follows
  as `?` and the fields joined with `&`, each value written as an address needs it. A
  body's sample follows on the next lines, as JSON with an indent of two spaces. With no
  project chosen, `{project}` stays.
- **The sample of a `GET` is a link** when its address's only part to fill is
  `{project}`, or it has none, and a project is chosen where one is needed. It leads to
  the address with the sample's query. So the search's sample is a link, though its
  address is none: the sample carries the query the address needs.
- **Beside "Sample" stand two buttons.** "Copy address" for a `GET`: the whole address,
  with where the portal answers and the sample's query. "Copy body" for a `POST`: the
  JSON. Then "Copy as curl" for both: `curl '<the whole address>'` for a `GET`, and for
  a `POST` three lines, `curl -X POST '<the whole address>' \`, then
  `  -H 'Content-Type: application/json' \`, then `  -d '<the body>'`. A `'` inside a
  body is written `'\''`, and one inside an address `%27`, so that the command stays
  whole. When a part of the address is left to fill, such as `{item}`, the command has
  `-g` after `curl`, so that curl sends the braces as written and takes them for no
  pattern of its own.
- **After every address with a method stands a mark of two squares,** in the panels
  "API" and "For agents and Claude Code": it copies the whole address, with the chosen
  project's key in place of `{project}`. The panel "With no line yet" has it too. The
  rows of the panel "Pages" have none.
- **Where the portal answers is read in the browser,** from the page's own address, so
  that what is copied is right on any port.
- **A button that copied reads "Copied" in green** for about a second and a half, and
  the mark shows a tick. When the browser refuses, it reads "Not copied" in red, and the
  mark shows a cross.
- **The panel "API" gains a line under its first,** in the same small muted look: "Every
  GET of a project also takes the query `session`, a session's number: the read then
  counts as that session's sign of life." The human's choice did not name it. It is one
  line in place of a row in the fold of some forty addresses.
- **No fold is open when the page loads,** and a reload closes them.
- **Copying changes nothing on the portal,** so "Pages only show" holds. The page has a
  script for it, its first.

## What each address answers (AP-304)

Added on 2026-12-12, with AP-304, on the same sample as "What each address takes
(AP-303)" above. Until then an answer was seen only by calling the address, and an
address that writes could not be tried without writing to the record. The sample has
the look. What it cannot show is here.

**The sample portal**

- **The answers come from a portal of its own, inside the portal:** put together as the
  real one is, on a record of its own that starts empty and is held in memory. It shares
  nothing with the real record, and nothing of it is written to a disk.
- **It stands in for what reaches outside:** its Telegram is not connected and is never
  called. Its worktree script touches no folder and no git, and answers as the script
  does for a worktree that was made, brought up to date and removed. Its log prints
  nothing. None of its timers is started.
- **It stands in for the disk too.** The addresses of the clone and of the worktrees ask
  whether a folder is there and what its real path is, outside the script. That
  question is handed to the portal when it is put together: the real portal asks the
  disk, as today, and the sample portal answers that every folder is there, under the
  path it was named by. So its answers are the same on every machine.
- **Its hold for a question lasts no time,** so a call that waits for an answer comes
  back at once, also for a question that is still open. The scenario answers its
  question before it waits all the same.
- **Its clock has no time zone of the machine:** its days and weeks are those of UTC.
- **The real portal is handed what makes the sample portal, where it is put together,**
  as it is handed what makes its pages. The sample portal is handed none, and its record
  in memory is closed once the answers are kept.
- **It runs no scenario of its own.** Its `GET /addresses`, which the scenario calls as
  any other address, answers what each address takes, with the made sample and no
  answer, as after a run that failed. Otherwise the first answer would never end.
- **It has the table of lines of the portal that makes it,** also when a test hands its
  portal a table of its own.
- **The tests' portal makes no sample portal** unless a test asks for one, so that the
  other tests of `GET /addresses` cost no more than before.
- **Its clock is fixed:** it starts at 2026-01-01T00:00:00Z and moves on one second with
  each call of the scenario, and not within a call. So the answers are the same each
  time the portal starts.
- **It is made and asked at the first answer of `GET /addresses`,** once, and what it
  answered is kept, as what each address takes is. Two first answers at the same moment
  share the one run. After that it is let go: nothing of it stays but the answers.
- **The run has 10 seconds at most.** One that takes longer has failed as a whole.
- **When the run fails as a whole,** because the sample portal cannot be put together, a
  call throws outside an answer or the run takes too long, no address has a sample answer, the portal logs one
  line that says so, and the run is not tried again until the portal starts again. The
  rest of `GET /addresses` is as before.
- **What the run costs is measured before the commit,** on this machine: the first
  answer of `GET /addresses` with it and without it.

**The scenario**

- **One list in the code names the calls, in their order:** each has its method, its
  address with every part filled, and its query or its body. It is written by hand,
  once, and each call leaves what the calls after it need: a project, a session, a
  slice, an epic, a work item that is held, a finding, a question, a retrospective.
- **Every address of the API that has a line is called at least once.** The first call
  of an address in the list is its sample, and that call's answer is its answer.
- **A call that names no query and no body sends the made one** of "What each address
  takes (AP-303)". A call names its own where the made one would be refused, would
  leave the record in the way of a later call, or would answer with nothing to show: finishing names no cause, since the work
  item is no defect, and the event log is asked from the time of the last call before
  it that wrote, so that its answer is short and not empty. The list works that time
  out from the call's place; it is not written as a time. The switch for Telegram is
  sent `on: false`, which the sample portal answers with 200. The search and the list
  of work items are asked so that each finds a work item, with every field still in
  the query.
- **The call that hands off is the last of its session.** A second session is opened
  where a call needs one after that.
- **A test holds the list against the API:** it fails for an address with a line and no
  call, and says which; for a query or a body that does not fit its own schema; and for
  a sample whose answer is not 200.
- **A sample whose answer is not 200 while the portal runs** is kept and shown as it
  is: it is what the portal said. The test above is what refuses it.
- **A test holds the size:** the whole answer of `GET /addresses` stays under 300,000
  characters.

**What `GET /addresses` gains**

Each address of the API that the scenario called has `sample` and `answer`:

```json
{
  "method": "POST",
  "address": "/api/projects/{project}/items/{item}/claim",
  "what": "Claims the work item for a session.",
  "takes": { "body": { "fields": [], "rules": [] } },
  "sample": {
    "address": "/api/projects/AP/items/AP-2/claim",
    "body": { "session": 1, "sessionName": "text" }
  },
  "answer": {
    "status": 200,
    "body": { "item": { "id": "AP-2", "status": "started" }, "notes": [], "sessionName": "text" }
  }
}
```

- **`sample.address`** is the address as the scenario called it, with every part filled
  and no query. **`sample.query`** and **`sample.body`** are what it sent, and each is
  there only when the address takes it.
- **The made sample moves out of `takes`:** `takes.query` and `takes.body` keep `fields`
  and `rules`, and lose `sample`. An address has one sample, the one that was sent.
- **`answer.status`** is the status, and **`answer.body`** the JSON, as the sample
  portal gave them. An answer that is no JSON has its text in `answer.text` in place of
  `body`.
- **When the run failed as a whole,** an address that takes something has a `sample`
  with the made query or body alone, and no address has an `answer`. An address outside
  the API has neither, ever.

**The page**

- **Every address with an `answer` has a fold,** also one that takes nothing. Its tip
  then reads "Takes nothing. Click for what it takes and answers.", as the sample has
  it. The tip of an address that takes something ends the same way. Without an `answer`
  a tip ends ". Click for what it takes.", as before.
- **Under "Sample" stands the request as before:** the method and the address as the
  row writes it, with the chosen project's key in place of `{project}` and every other
  part as it is written, then `sample.query` or `sample.body`. The buttons copy the
  same. The parts that the scenario filled are not shown there: they are the sample
  portal's, and name nothing of the chosen project.
- **Under it, "Its answer":** the status on a line of its own, then the body as JSON
  with an indent of two spaces, in a box that is about 19 lines high at most and
  scrolls, as the sample has it.
- **Beside "Its answer" stands the button "Copy":** it copies the body, without the
  status. It reads the body from the box, so that an answer is in the page once.
- **An address without an `answer` looks as in "What each address takes (AP-303)":** a
  fold with what it takes and the request, or no fold when it takes nothing.
- **An id inside an answer is no link.** "Everything links" does not hold in the JSON of
  a sample or an answer: it is shown as the portal gave it.
- **A sample's body may name the sample portal's ids too,** such as the work items of
  an order. An address that writes and has no part but `{project}` writes to the chosen
  project when its copied command is pasted as it is, as before.
- **The ids in an answer are the sample portal's,** such as AP-1, while the request
  above it names the chosen project and keeps `{item}`. AP-309, the sample of a `GET` of
  one thing names a real one of the project, brings the request of a `GET` to a real
  one.

## The page for an address that is not there (AP-244)

Added on 2026-12-09, with AP-244. A human who mistypes an address, or cuts one back,
such as to `/projects/AP/slices`, gets a page with a way back. Until then the browser
showed the API's refusal as a line of JSON, with no link:
[the review of the addresses](addresses-review.md) has what was found. The page has the
look of the page that says a project does not exist, so it has no sample. The human chose
the change on 2026-12-09, from the review, and sees the page on a second portal before it
is pushed.

- **Who gets the page:** a request that no address answers, when all three hold. Its
  method is `GET`. Its `Accept` header holds `text/html`, in any case of letters, as a
  browser's does. And the first part of its path is none of `api`, `mcp` and `v1`.
- **Every other request that no address answers gets the refusal as JSON, as before:**
  one with another method, one that does not ask for `text/html`, such as `curl` with
  no header, which asks for `*/*`, and one under `/api/`, `/mcp` or `/v1`. So an agent
  that calls with `curl` and leaves `/api` out of an address still reads the line of
  refusal as JSON, and one whose tool asks for `text/html` reads the same line on the
  page. An address of the API never answers with a page of HTML.
- **The first part of the path is what stands between its first and its second `/`.**
  `/apix` and `/api-old/x` get the page; `/api/`, `/api/x`, `/mcp`, `/v1` and `/v1/x` do
  not. `/api` itself is the page of pages and API. The three names are told by their
  small letters, as the addresses are: `/API/x` gets the page.
- **The page:** the status 404; a head that holds the row of links alone, as a page of no
  project has it, with "All projects" and "Pages and API" and none marked; the heading
  "No such address", which is the tab's title too; and one line, the refusal as the API
  words it: "There is no address GET /projects/AP/slices: check the method and the
  path." The line is the door's own, word for word: it has the path decoded, so
  `/projects/%3Cb%3E/x` is written `/projects/<b>/x`, with its characters escaped as in
  every text of a page. A long path wraps inside the page.
- **The row is the way back.** The page has no other link.
- **The page reads no address of the API.** It cannot: the API has an address at many of
  these paths, such as `/projects/AP/slices`, and would answer with its list. The line
  is made where the refusal is made today, for a request that no address answers.
- **It does not say when it was loaded,** as the pages that say a project or a thing does
  not exist do not: what it says does not change.
- **`HEAD` is not `GET`:** a `HEAD` request that no address answers is refused as
  before.
- **The log at the door** has it as it has the page for a project that does not exist:
  the method, the path and 404, with no line. The path says which address it was.
- **A path inside a project that exists gets the same page,** with the row of no project:
  the page does not read the project.
- **Tried on 2026-12-09 on the running portal,** with `Accept: text/html`: `/nope`,
  `/projects`, `/projects/AP/`, `/projects/AP/slices`, `/setup/x` and `/apix` each
  answer 404 and the refusal as JSON today, as `/mcp`, `/v1` and `/v1/x` do, and as a
  `POST` to `/nope` does.
- **What a browser asks for was tried too,** on this machine, with the Chromium of
  `tools/page-picture.sh` and a listener that prints the header: its `Accept` starts
  with `text/html,application/xhtml+xml`.

## The Sessions page (AP-245)

Added on 2026-12-09, with AP-245, on a sample the human agreed:
[the page of all sessions](samples/all-sessions-look.html). A page lists every session of
a project. Until then the Project page showed the last twenty, and an older session was
reached only from a page that names it, such as its work item's: on that day the project
had 82 sessions.
[The review of the addresses](addresses-review.md) has what was found. The sample has the
look. What it cannot show is here.

**The address**

- **The page is at `/projects/{project}/sessions`,** and reads
  `GET /projects/{project}/sessions`: the REST address without `/api`, as every page has
  it.
- **That address answers more than before.** Beside `sessions` it has `asOf`, and
  `project` with `key` and `name`, as the other answers a page is made from have them.
  Each session of `sessions` keeps every field it had, and gains what a row of the
  Project page's "Recent sessions" has: `usage`, its tokens and money for each model and
  effort; `time`, with `workingMs`, `waitingMs` and `unassignedWorkingMs`; and
  `lastReportAt`, left out for a session none of whose runs reported. They are what an
  entry of the Project answer's `recentSessions` has beside its `session`, worked out by
  the same code, so a session reads the same in both places. Here they stand among the
  session's own fields, not beside them: a reader of today finds every field where it
  was.
- **The order of `sessions` stays as it was,** by number, the first session first.
- **Two programs read this address today,** and neither breaks on an answer with more in
  it: the worktree script, before it makes, brings up to date or removes a worktree,
  and the public site's figures. Each reads a few fields of a session and passes over
  the rest. The tab's title reads one session's address, not this one.
- **Timed on 2026-12-09 on the running portal,** with 82 sessions: the address answers
  in 0.03 seconds today, and working out the three new fields for every session takes
  about 0.1 seconds on a copy of the record. The worktree script waits up to 5 seconds
  for the answer.

**The page**

- **The head** is that of a place in a project, as the Worktrees page has it: the row of
  links, the project's name, linked to its page, its key, and "Sessions"; on the right
  when the page was loaded. The tab's title is the project's key and "Sessions", such
  as "AP Sessions", as "AP Worktrees". No link of the row is marked.
- **One panel, "Sessions",** with the count of the sessions beside its heading.
- **The table is that of "Recent sessions",** with its columns and its rows, word for
  word: the session with its name, its agent, when it started, how it ended, its
  tokens, its money and its working time, and "no data" for a session none of whose
  runs reported. "2. Project" below has what each says.
- **Every session of the project is there, newest first,** on one page: live, handed off
  and found dead. The page writes the answer's sessions from the last to the first.
- **A project with no session** has the panel with the count 0 and the line "No sessions
  yet."
- **A project that does not exist** gets the page that says so, with 404, as every page
  of a project does.
- **The page does not update itself.** It says when it was loaded.

**The ways to it**

- **The Project page's "Recent sessions" ends with the link "All sessions",** under its
  table, in small letters. It is there whenever the project has a session, with twenty
  or fewer too. A project with no session has no link.
- **The page of pages and API lists it,** as "Sessions", after Worktrees: "Every session
  of a project: how each ended, its cost and its working time." Its address needs only
  a project, so it is a link there. The portal has 12 pages with it. The line of
  `GET /api/projects/{project}/sessions` there reads "Every session: live, ended and
  dead, each with its cost and its working time."
- **The row of links does not have it:** it is one click from the Project page.

**Left out**

- **Pages of so many rows each.** 82 sessions are 82 rows. When the list is long enough
  to be slow, it gets them.
- **A filter, and an order other than newest first.**
- **A total at the foot of the table.** The Quality page has the project's cost and
  time.

## The six pages

A seventh, the Slice page, was added on 2026-12-05, with AP-52. What it shows, and what
the Project, Item and Activity pages show of slices, is in
[epics and slices](epics-and-slices.md), "The pages that show slices (AP-52)".

An eighth, the Epic page, was added on 2026-12-05, with AP-80. What it shows, and what
the Project, Item, Slice and Activity pages show of epics, is in
[epics and slices](epics-and-slices.md), "The pages that show epics (AP-80)".

A ninth, the Retrospective page, was added on 2026-12-07, with AP-154. What it shows,
and the links to it from the Quality and Item pages, is in
[the retrospective](retrospective.md), "The Retrospective page (AP-154)".

The Worktrees page was added with AP-226: each folder of a project's clone, with its
branch, the live sessions at work in it, and its figures, linked from the Project page's
head, and since AP-242 from the row of links on every page. Since AP-229 its buttons
make a worktree, bring one up to date and remove one.
[Worktrees](worktrees.md), "The Worktrees page", has it.

The page for an address that is not there was added with AP-244: "The page for an
address that is not there (AP-244)" above has it.

The Sessions page was added with AP-245: every session of a project. "The Sessions
page (AP-245)" above has it.

The page of pages and API was added with AP-243: every page and every address the portal
answers at, each with a line that says what it does. "The page of pages and API
(AP-243)" above has it.

The Activity page of all projects was added with AP-298, with its panel "Timeline"
first: what is happening now in every project, on one page, at `/activity`.
[The Activity page of all projects](all-projects-activity.md) has it.

### 1. Projects

The list of projects. For each one:

- name;
- items by status: open, started, done;
- open defects;
- live sessions;
- when the last handoff was.

Archived projects are listed apart, below the others. They come with AP-98, a project
can be archived and brought back: until then the portal cannot archive a project, and
the page lists none.

Built on 2026-12-08, with AP-18, from a sample the human agreed that day:
[the sample](samples/projects-look.html). The sample has the look. What it cannot show:

- **The address is `/`,** the portal's first page.
- **The page reads `GET /standings`,** a new address of the API: every project with
  where it stands. `GET /projects` stays as it is, each project with its key and name
  alone: Telegram's timer reads it every 5 seconds, every page of a project but the
  Project page reads it for the project's name, the restart's check and
  `tools/time-answers.ts` ask it, and the setup guide reads it for the keys that are
  taken.
- **`GET /standings` answers `asOf` and `projects`,** the projects in the order they
  were created. Each has:
  - `key` and `name`;
  - `counts`, with `open`, `started` and `done`: the project's work items by status,
    the archived ones left out;
  - `openDefects`: how many of its defects are open or started;
  - `liveSessions`: how many of its sessions are live, the ones the Project page's
    "Now" lists;
  - `lastHandoff`, when the project has one: the `session` that made it and `at`, when.
- **The head** reads "Projects", and beside it how many: "2 projects on this portal.",
  or "1 project on this portal.". With none it reads nothing beside it.
- **Two things were added to the list above, and the human agreed them on the
  sample:** a bar of the work done, and under each project's name links to its
  Activity page and its Quality page.
- **A row's cells:**

  | Cell | What it reads |
  | --- | --- |
  | Project | The name, linked to the Project page, and the key. Under them "Activity" and "Quality", each linked to that page of the project. |
  | Work items | Three figures, as the Project page's head has them: "28 open", "7 started", "155 done". A project with none reads "0 open", "0 started", "0 done". |
  | Done | The bar of the Project page's slices and epics, with the share of open, started and done work items that is done, rounded down, and "155 of 190" beside it. With no work item: "no work items yet", muted, and no bar. |
  | Open defects | The count, red when it is above 0, and a muted "0". |
  | Live sessions | The count, green, linked to the project's Activity page. With none: "none", muted, and no link. |
  | Last handoff | "session 52", linked to that session's page, then when: the time as the Project page's "Last sign of life" writes it, such as "11:07:29, 47 min ago", with the date before it when it was not today. With none: "no handoff yet", muted. |

- **A project whose work items are all archived** reads as one with none.
- **With no project,** the panel has no table and reads "No project yet.".
- **The page's title,** in the browser's tab, is "Agents Portal".
- **It does not update itself.** It says when it was loaded, as every page but the
  Activity page does.
- **What it costs:** for each project, a read of its work items, of its sessions and
  of its handoffs, and nothing of its claims, slices, epics, commits or recent work.
  Measured on a copy of the real record on 2026-12-08, of 45,017 entries: about 0.013
  seconds, against 0.051 for the Project page's answer.
- **Left out,** until AP-242: a link back to this page from the other pages. They linked
  to their project, and the list was reached at `/`. Since AP-242 the row of links of
  every page starts with "All projects", to this page: "The row of links (AP-242)"
  above. A session's name beside "session 52" comes
  with AP-181, the pages write a session with its name. The link to the Telegram page
  comes with AP-168, the Telegram page.

### 2. Project

Where one project stands. It is the briefing an agent gets, written out for a human.

| Section | What it shows |
| --- | --- |
| The head | The counts of work items by status, then one line on the commits that are not pushed, and on which branches. Added on 2026-12-06, with AP-58: [commits and pushes](commits-and-pushes.md), "Where they are shown". |
| Now | Each live session: the item it holds, for how long, and its last sign of life. Sessions found dead since the last handoff. |
| Last handoff | Done, left and learned, and when. |
| Started | Items that were started and are not done, with kind and title. |
| Open | Open items in their order, with kind and title. |
| Recently done | The last items marked done. |
| Recent sessions | The last twenty sessions: how each ended, its cost and its working time. Since AP-245 it ends with the link "All sessions", to the Sessions page. |
| Search | A text search over the project's items, notes and handoffs. Built on 2026-12-06, with AP-96, as the page's first section: "The Project page's search box (AP-96)" below. |

Older handoffs have no list page of their own. They are reached through item pages, through
the API, and since AP-245 each through its session, from the Sessions page, which lists
every session of the project: "The Sessions page (AP-245)" above. Until AP-245 older
sessions had no list page either.

### 3. Quality

Cost, time and defects for one project, over one of three fixed periods: the last 7 days,
the last 30 days, or everything.

Built on 2026-12-06, with AP-20. "The Quality page, exactly" below has its address, its
form, and the wording of each figure. The section "Sub-agents" is headed "Agents" there,
and "Faults caught" and "Finders" stand between it and "Defects". Since AP-55, "Faults
by work item" stands after "Finders". Since AP-128, "Retrospectives" stands after it:
[the retrospective](retrospective.md), "The Quality page and the feed, first part
(AP-128)". Since AP-251 that section has a table of the work finished after
each retrospective: "The work after each retrospective: the address and the table
(AP-251)" there.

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
address: weeks (AP-38)", has the rules of the figures of a week. Since AP-20 the chart
of defects has the faults caught beside them, and a table of the weeks follows the
charts.

### 4. Item

Everything about one work item.

- title, kind, status and description;
- notes, oldest first;
- findings, oldest first: when, who found it, the text, and whose work it counts against
  or "rejected", or since AP-56 "for later"; and the work item's rework, at least. Added on 2026-12-05, with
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
  [commits and pushes](commits-and-pushes.md), "Where they are shown";
- history: the item's events.
- for a retrospective's work item, a line that links to its Retrospective page. Added on
  2026-12-07, with AP-154.

### 5. Session

Everything about one session.

- which agent, when it started, and how it ended: handoff, found dead, or still live;
- runs: the main agent and each sub-agent, with model, effort, tokens and time;
- claims in order: which item was held, and when;
- the handoff;
- cost and time not assigned to any item;
- the portal's own share of the session's tokens (estimate);
- stretches with no data.

**The Session page (AP-22)**

Settled on 2026-12-07. It is built in the look of the Activity and Project pages: the
compact head, sections in panels and the clocks of `docs/design/samples/activity-look.html`.
"Stretches with no data" is left out: no answer says where the reports stop, and AP-9,
time without reports reads "no data", has it.

- **The address it reads:** `GET /projects/{project}/sessions/{session}`, which gains
  `claims`: every claim the session made, in the order they began, each with the work
  item's id and title now, when it began, and when it ended, absent while it is held. A
  claim ends as on the Item page's claims, `getOfWorkItem` of `src/record/claims.ts`:
  the same rule, read for one session. The other fields stay as they are. No other
  reader of the answer changes: the MCP tools `finish` and `finding` read `item` alone.
- **The page** is at `/projects/{project}/sessions/{n}`, headed "Session n", with the
  time it was loaded. A session the project does not have, or a number that is not a
  whole number from 1, gets the page that says there is no such session, with 404, as
  the Slice page does for a slice. The address answers 400 for a number that is not
  one, so the page judges the number before it asks.
- **The head:** its agent; when it started; how it stands, as the Project page marks a
  session: live, found dead, or ended. A live session has its last sign of life, a dead
  one when it was last seen, an ended one when it handed off. The work item it holds
  now, linked, when it holds one. A dead session holds none, as its claim lapsed: its
  last claim is in "Work items held", ended.
- **"Work items held":** one row for each claim, oldest first: the work item, linked,
  with its title, when the claim began, when it ended or "still held", and how long it
  lasted. With none: "It held no work item."
- **"Runs":** the main agent and each sub-agent, as the Activity page's runs table shows
  a live session's, finished runs included, with one more column: each run's working
  time, from `workingMs`. A run gets its finish only from a handoff
  (`src/record/run-reading.ts`), so a run of a session found dead that has no finish
  shows "stopped" and the session's last sign of life, never the running mark.
- **"Cost and time":** its working time and its waiting; the tokens, money and working
  time on no work item, from `unassigned` and `time`; and the portal's own share of its
  tokens, from `overhead`. Money and the portal's share are marked as estimates. When
  no run of the session has a report, its times and its tokens on no work item read
  "no data", never 0, and so does the portal's share when the session has no tokens.
- **"Handoff":** its done, left and learned, as the Project page shows the last
  handoff. With none: "No handoff yet." while it is live, and "No handoff: it was found
  dead." for a dead one.
  A path in it is not linked to GitHub, as on the Project page since AP-138: the session's
  answer has no repository address.
- **Every session named on a page links to its page,** by the rule "Everything links"
  above, wherever a page writes a session's number: among them the feed and the
  histories; the Activity page's live sessions, its sessions found dead and its work
  under way; the Project page's live sessions, sessions found dead, Started list, recent
  sessions and last handoff; the Item page's claims, notes, cost table and commits;
  the Quality page's retrospectives; the
  Retrospective page's head; and the search's handoffs. An API caller stays plain text.
  A `title` of a bar's mark stays text. Telegram's messages do not change.


### 6. Activity

Agreed on 2026-12-05.

What is happening in one project now. It is reached from the Project page, and it is the
only page that updates itself. Since AP-106 it is also the only page that changes
something: under the line that says when it was updated, one line says whether Telegram
is on for the project, with a button that turns it. Since AP-110 the line also says
since when Telegram was not reached, while the last try to send failed.

| Section | What it shows |
| --- | --- |
| Timeline | Since AP-175: a lane for each live session over the last 2, 5, 10 or 30 minutes, as the page's first panel, with each run's model and effort and a switch that hides them. Since AP-176 a session that waits for the human's answer shows it, with a band and in its lane's head. The page's address takes `minutes` and `models`. [The timeline](timeline.md) has it. Since AP-257 it also says how fast the project spends now, in estimated money and output tokens a minute, with a trace over those minutes and a figure for each live session. [The speedometer](speedometer.md) has it. |
| Work | Since AP-40, the Activity page as a live dashboard: each work item under way, with the session that holds it and for how long, the runs at work on it now and the last thing that happened to it; the work items finished today; and how many are open. "The section 'Work'" below has it. |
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
- Telegram was turned on or off for the project. Added on 2026-12-06, with AP-108:
  [Telegram](telegram.md), "The feed's sentence", has the sentences;
- a sub-agent started or finished;
- a session told the human something. Added on 2026-12-12, with AP-294:
  [a message from an agent](agent-messages.md), "The pages", has the sentence;
- a commit was made, commits arrived that were already pushed, or commits were pushed.
  Added on 2026-12-06, with AP-58: [commits and pushes](commits-and-pushes.md), "Where
  they are shown", has the sentences;
- the clone was made known. Added with AP-225: [worktrees](worktrees.md), "What is
  recorded", has the sentence;
- a worktree was made, brought up to date or removed. Added with AP-227:
  [worktrees](worktrees.md), "What is recorded", has the sentences;
- findings were sorted into kinds of fault. Added on 2026-12-06, with AP-128:
  [the retrospective](retrospective.md), "The Quality page and the feed, first part
  (AP-128)", has the sentences;
- a suggestion was made, put into effect, judged as helped or withdrawn. Added on
  2026-12-06, with AP-142: [the retrospective](retrospective.md), "The Quality page and the feed, second part (AP-142)", has the sentences.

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
  Since AP-96 the Project page with a `search` reads a second REST address too,
  `GET /projects/{project}/search`, under a name of its own, `text`: "The Project
  page's search box (AP-96)" below.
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
  Since AP-56, a finding for later reads "for later" there, with the work item it
  concerns: [review findings](review-findings.md), "A finding for later (AP-56)".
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
  Since AP-96 the address takes `search`, and with a search the page is made from
  `GET /projects/{project}/search` too: "The Project page's search box (AP-96)" below.
- **The head** is the project's name and key, the line that says when the page was
  loaded, a link to the Activity page, and the counts: "12 open, 1 started, 31 done".
  Since AP-20 a link to the Quality page follows the link to the Activity page: "The
  Quality page, exactly" below.
  Since AP-242 the head has neither link: the row of links on every page has them, "The
  row of links (AP-242)" above.
  Since AP-27, archived work items are counted after the three when there is one, and
  are in none of the page's lists.
  Since AP-58 one line on the commits that are not pushed follows the counts:
  [commits and pushes](commits-and-pushes.md), "Where they are shown".
- **The sections, in this order:** Now, Last handoff, Started, Open, Recently done,
  Recent sessions. Each is always there, and one with nothing in it says so in one line.
  Since AP-52 a section "Slices" comes after Last handoff, and the open work is listed
  under its slice. Since AP-80 a section "Epics" comes after Slices. Since AP-96 a
  section "Search" comes first, before Now.
- **Search is left out** until the `search` address is built, with S4-01. The page does
  not name it. Since AP-24, on 2026-12-06, the address is built; the page's search box
  is a work item of its own, and until it is built the page still does not name it.
  Since AP-96, on 2026-12-06, the box is built: "The Project page's search box (AP-96)"
  below.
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
  working time. Since AP-245 it ends with the link "All sessions", to
  the Sessions page: "The Sessions page (AP-245)" above.
- **Links:** every work item the page lists links to its Item page. An id inside the
  text of a handoff is text, and is not linked. The Item page and the Activity page now
  link to the Project page, in their heads. The Item page's link to the Activity page
  goes, on the page of an unknown work item too: the Project page has it. Since AP-242
  every page links to the Activity page again, in its row of links. Sessions get
  their links with the Session page.

**The Project page's search box (AP-96)**

Settled on 2026-12-06, with AP-96. Until then the search was reached only by an agent,
with `look_up`, or by typing the API's address. The search itself is as AP-24 built it:
[the API and MCP surface](api-and-mcp.md), "Search". Nothing of it changes, and neither
does any answer of the API.

*The address*

- **The page's address takes `search`:** `/projects/{project}?search=hand+none`. It is
  taken or left. Given more than once, the first one counts, and no test pins that.
- **A search text has a word** when it holds a character that is not white space, by
  the API's own rule: JavaScript's `\S`.
- **With no `search`, and with one that has no word,** the page is the page without a
  search: the box is empty, nothing stands under it, and the search address is not
  asked. So `?search=` and `?search=+++` are that page, with status 200.
- **With a `search` that has a word,** the page first reads `GET /projects/{project}`,
  as before, and then `GET /projects/{project}/search` with `text`, the search text as
  it was given, nothing trimmed, and with no `kind`, no `status` and no session. So a
  search from the page records nothing, and is nobody's sign of life.
- **The text is put into that address with `encodeURIComponent`,** so that the search
  gets each character of it: a "+", an "&" and a "#" stand for themselves. The plus
  sign that a form writes for a space is a space already when the page gets the text.
- **A project that does not exist** gets the page "No such project" with 404, as
  before, with a `search` too. The search address is not asked then.
- **The two answers are of two moments,** a few milliseconds apart. The line "As of"
  says the first, and a handoff's time is written against it.

*The section*

- **"Search" is the page's first section,** between the head and Now, under
  `<h2>Search</h2>`. It is always there.
- **The box** is a form that asks for the page itself:
  `<form class="search" method="get" action="/projects/AP">`, with the project's key
  in the address as every link of the page has it. In it, in this order: one
  `<input type="search" name="search">` with `aria-label="Search this project"` and
  `placeholder="Words of a work item, a note or a handoff"`, and one
  `<button type="submit">Search</button>`.
- **The box holds the search text** as it was given, as the input's `value`, when the
  text has a word. Otherwise the input has an empty `value`.
- **Without a search nothing follows the form** in the section.

*What stands under the box, with a search*

`total` below is the number of `matches` plus `notShown`. "zebra" stands for the search
text as it was given, between two straight double quotes.

- **Nothing found,** when `matches` is empty: one muted line, `Nothing found for
  "zebra".`, and no table.
- **Found, and all shown,** when `notShown` is 0: one line, `1 match for "zebra".` for
  one, and `3 matches for "zebra".` for more, then the table.
- **Found, and some not shown,** when `notShown` is more than 0: one line, `The first 20
  of 24 matches for "zebra". Narrow the search to see the others.`, then the table. Its
  first number is the number of `matches`, and its second is `total`.
- **The line is not muted** when something was found. Each of the three lines is a
  paragraph of its own, and ends with a full stop.
- **The table** has one row for each match, in the order of the answer, and three
  columns, headed `Found`, `In` and `Line`.

*A work item's row*

- **`Found`:** the id, linked to its Item page and not in bold, then the kind as a
  mark, the status as a mark, and the title as it is, each after one space: as the
  section "Now" of this page names the work item a session holds, with the status's
  mark added after the kind's. The cell is one line: it names no slice and no epic,
  which a match does not have.
- **`In`:** `where` as the answer has it: `title`, `description` or `note`.
- **`Line`:** `line` as the answer has it, as plain text. For `where` `title` the cell
  is empty: the title stands in the first cell already.
- **An archived work item is never in the table:** the page asks with no `status`, and
  such a search finds none. So the mark "archived" is a case the answer cannot give
  here, and has no test.

*A handoff's row*

- **`Found`:** `handoff of session 15, at ` and its time as a clock time, in a
  `<span class="time">`, as the section "Last handoff" writes a time: with the date
  before it when it is not the day the page was loaded. Nothing in the cell is linked:
  a handoff has no page, and sessions get their links with the Session page.
- **`In`:** `where` as the answer has it: `done`, `left` or `learned`.
- **`Line`:** `line` as the answer has it, as plain text.

*Every row*

- **A line is shown as it is:** an id in it is text and is not linked, and a "- " at
  its start stays. It is one line, so it has no line break. A long one wraps.
- **Nothing in the table is muted,** and the marks are the two of a work item's row.
- **A text from the record or from the address is written as text.** A search text or
  a line such as `<b>"x"&` shows as those characters, in the box, in the line above the
  table and in the table.

*What it costs*

- **A search adds one read of the record** to the page. Measured on a copy of the real
  record on 2026-12-06, with 110 work items, on a portal that nothing else asked: the
  search address answered in 0.06 to 0.07 seconds, for a text with 7 matches, for one
  with 132 and for one with none. The project's own answer took 3.2 seconds, which
  AP-33, the portal stays fast as its record grows, has. Since AP-33 it takes about 0.08
  seconds. Since AP-120, what it takes on a record of 100,000 entries is in
  [the records](records.md), "What the answers keep".
- **The page does not ask again by itself.** It searches when the human sends the form.

*The older tests that change*

- **`test/pages/project-commits.test.ts`** has two tests that pin `<h2>Now</h2>`
  straight after the line on the commits. They pin `<h2>Search</h2>` there now.
- **`test/pages/project-page.test.ts`** has the test "the page does not name a
  search", which holds no longer. It goes, and the case "no `search`" below stands in
  its place.
- **No other test breaks:** no answer of the API changes, and the other tests of the
  page find a section by its heading.

*The tests it has*

On the page, each with a real answer of a portal of the tests:

- no `search`: the section is first, with the form word for word, an empty box and
  nothing under it;
- `?search=` and a `search` of white space alone: the same page as with no `search`,
  with 200;
- one work item found by its title: the line for one match, its row with the link, the
  two marks and the title, `title` and an empty third cell;
- an open, a started and a done work item found: each with the mark of its status;
- a work item found by its description, and one by a note: `description` and `note`,
  and the line;
- a handoff found in each of its three parts: the cell's words, its time, `done`,
  `left` and `learned`, and the line; a handoff of another day has the date;
- work items and handoffs together: the rows in the answer's order, and the line for
  many;
- more than 20 matches: the line with both numbers, and 20 rows;
- exactly 20 matches: the line for many, `20 matches for`, and not "The first";
- a line that starts with "- " and names an id: the "- " stays, and the id is not
  linked;
- a word that only a work item of another project has: nothing found;
- nothing found: the muted line, and no table;
- `?search=hand+none` and `?search=hand%20none` find the same: the plus sign of a form
  is a space;
- words in capitals find a line in small letters;
- the box holds the text as given, and a text and a line with `<`, `"` and `&` are
  written as text;
- `?search=+zebra+` keeps its two spaces, in the box and between the quotes of the
  line;
- a text with "+", "&" and "#" in one word, sent as `%2B`, `%26` and `%23`, finds the
  line that holds that word;
- a project that does not exist, with a `search`: the page "No such project", 404;
- a search from the page adds no event to the record;
- each other section of the page is as without the search: the page with a `search`,
  without its section "Search", is the page without one.

*Left out*

- **Narrowing by kind and by status,** which the address takes. So the box finds no
  archived work item.
- **The words marked in the line,** and a search while typing.
- **A box on any other page.**

**The look**

Settled on 2026-12-05, with AP-66, at the human's word: the Project page was lists of
long sentences in grey, and too bare. Until then no page had a colour of its own, and
the theme followed the system's setting.

*On every page*

- **One theme: dark, of high contrast.** It does not follow the system's setting. Every
  text has a contrast of at least 7 to 1 against what it stands on.
- **Its colours:** the page `#0b0d10`, a raised surface such as a table's head `#161a20`,
  lines `#5a6678` (since AP-122; `#3d4654` before), text `#f2f5f8`, muted text `#b4bfcc`, links `#6cb6ff`.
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
  | A commit's state. Added with AP-58. | pushed green, not pushed amber |

- **A mark is used wherever a page shows one of the first five** beside the thing it belongs
  to: in a table's cell, and in the head of the Item page, of the Slice page and of the
  Epic page. Since AP-55 a mark for who is also the head of a column, in the Quality
  page's "Faults by work item". Since AP-58 a commit's state is a mark too, in the Item page's section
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
- **Search,** since AP-96, is the box and its button side by side, and with a search
  one line and a table under them: Found, In, Line. The box and the button have the
  page's colours, not the browser's: the raised surface `#161a20`, the text `#f2f5f8`
  and a line of `#3d4654` around each, in the page's font. The box is wide enough for a
  few words. No test pins a style.
- **Now** is a table: Session, Agent, Holds, For, Last sign of life. Holds is the work
  item's id, linked, its kind as a mark and its title, or "nothing".
- **Last handoff** names its session and its time, then Done, Left and Learned. A line
  that starts with "- " is shown as an entry of a list, without the "- ". Any other line
  is shown as it is. Left is open. Done and Learned are folded, each under its name and
  the count of its entries, such as "Done (10)", and open at a click. One with no entry
  of a list is folded under its name alone. An empty one of the three, or one of blank
  lines only, reads "Nothing." and is not folded. Since AP-138 a path in it is linked:
  "A path in a text (AP-138)" has the rules.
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

*On the Activity page*

Settled on 2026-12-06, with AP-122, at the human's word, on a sample the human agreed:
the page was one dark sheet with faint lines, and one session ran into the next. The
sample is [samples/activity-look.html](samples/activity-look.html), made from a real
answer of the page; open it in a browser. Its spacing, sizes
and colours are the rules; this part has only what the sample cannot show. The page
shows what it showed before, from the same answer of the API, and the project's name,
which that answer does not have: the page reads it from `GET /projects` at each load
and each update. That list answers in about 9 ms. Where this part differs
from another part of this doc or of [Telegram](telegram.md), this part holds.

- **Lines on every page** are `#5a6678`, about 3.3 to 1 against the page, in place of
  `#3d4654`, which was about 2 to 1.
- **The head** is two lines on the left and two on the right, under them one line across.
  - Left: the project's name, linked to the Project page, its key as a small grey tag,
    then "/ Activity". The link "AP" above the title goes.
  - Right, first line: a green dot, the word "Live" and the time of the last update as a
    clock, `15:17:11`, in amber digits. The dot's text under the pointer is "The page
    updates itself every 5 seconds."
  - Right, second line: the Telegram line, below.
  - The head stays at the top of the window while the page scrolls.
- **When the portal does not answer,** the first line on the right reads, in red: "The
  portal has not answered since 15:17:11, showing what it last got", with the time of
  the last update it got as a red clock. It takes the place of the notice at the top of
  the page, "The portal does not answer. This page shows what it last got, and keeps
  asking.", which goes.
- **An ask with no answer after 10 seconds is not answered.** Added on 2026-12-07, with
  AP-160: until then an ask waited with no limit, so a portal that took the request and
  never answered left the page reading "Live" with an old clock, and it never asked
  again.
  - The 10 seconds run on the browser's own clock, from the moment the page asks, and
    hold until the whole answer is read. The page then stops the ask. A tab the human
    does not look at may run its clock late, so the limit is at least 10 seconds.
  - It is then an ask that failed: the red line shows when it is the newest ask, and an
    older one changes nothing, as for any failure (AP-159).
  - The next update is asked 5 seconds after that, as after any ask, so the page keeps
    asking while the portal does not answer.
  - The same limit holds for the ask that the Telegram switch makes once its call has
    ended.
  - **The switch's own call has a limit of 20 seconds,** since the portal's turn waits up
    to 10 seconds for Telegram, and does its own work besides. With no answer by then the
    page stops the call, and it has ended with no answer: the page asks for itself again
    at once, and the switch can be used again, as [Telegram](telegram.md) says of a call
    with no answer. The turn may still be made on the portal; the page then shows it at
    the next update.
  - Why 10: the answers of the Activity page took 28 to 61 ms on a copy of the real
    record on 2026-12-07, and the first after a start 0.74 s, so 10 seconds is far above
    any answer the portal gives.
- **Each update shows itself:** the dot pulses once when new content is put in place,
  and the word "Live" fills from dim to full green over the 5 seconds until the next
  ask. With the system's setting for less motion, neither moves.
- **The Telegram line** is one mark, a paper plane and the words, then the switch, then
  "via @<bot>" muted. It says what the line said before, in these words:

  | `connected` | `on` | Mark | Then |
  | --- | --- | --- | --- |
  | true | false | `Telegram off`, grey | the switch, off; `via @<bot>` |
  | true | true | `Telegram on`, blue | the switch, on; `via @<bot>` |
  | true | true, with `notReachedSince` | `Telegram not reached`, red | "since" and the time as a red clock; the switch, on; `via @<bot>` |
  | false | false | `Telegram not connected`, amber | `Connect it with bash tools/telegram.sh connect, from any folder of the repository.` |
  | false | true | `Telegram not connected`, amber | the switch, on; then the same sentence |

  - **The switch is the button** of "The button" in [Telegram](telegram.md), with its two
    attributes, drawn as a switch. Its text under the pointer, and its name for a
    screen reader, is "Turn off" or "Turn on", the words the button had.
  - **While Telegram is on and reached,** a faint lighter blue drifts slowly behind the
    mark. With the system's setting for less motion it does not move.
- **Work, Sessions and Feed are each a panel,** with its title in capitals on the right
  of a bar across its top. The count of Work stays after its title.
- **Each live session is a card:** a green edge on its left, and a head with a green
  ground: "Session 21", its agent, and the mark "live". Under the head, what it holds,
  as before, then one line of three figures: "Last sign of life", "Tokens" and "Money
  (estimate)", each a word and its figure. Since AP-264, "You last spoke" and "Context"
  stand after "Last sign of life":
  [when the human last spoke](human-and-context.md), "What the page shows". Then its runs, and the fold of its finished
  runs, inside the card. The sessions found dead keep their table, inside the panel
  Sessions after the cards, under the heading "Found dead since the last handoff".
- **A run is a mark** in the column "Run", as in the section "Work": "main" for the main
  agent, else the sub-agent's type, and "sub-agent" when the type is not known, in the
  colours of "The look". A cell of the runs stays on one line; a heading may wrap.
- **Each line of the feed** has a strip on its left in the colour of its mark, and its
  slice and its epic after the sentence are smaller.

*On the Project page, since AP-131*

Settled on 2026-12-06, with AP-131, at the human's word, on a sample the human agreed:
the page was one dark sheet of eleven sections, about 5,000 pixels tall, with a head of
seven lines. The sample is [samples/project-look.html](samples/project-look.html), made
from a real answer of the page. Its spacing, sizes and colours are the rules; this part
has only what the sample cannot show. The page shows what it showed before, from the
same answers of the API. Where this part differs from "On the Project page" above or
from another part of this doc, this part holds.

- **The head** is two lines on the left and two on the right.
  - Left: the project's name, its key as a small grey tag, the figures in a row, each a
    number and its word ("30 open", and "2 archived" when there is one), the links
    "Activity · Quality", and the line on the commits that are not pushed, small and
    muted. The two links stacked under the title go.
  - Right, first line: "As of", the time the page was loaded as an amber clock, and
    "· reload to see it now", in place of "As of 14:03:22. Reload to see it as it is
    now." Its text under the pointer is "This page does not update itself. Reload to see
    it as it is now."
  - Right, second line: the search box and its button. The section "Search" with its
    heading goes. With a search, the panel "Search" comes first, before Now, with the
    line and the table it had.
  - The head stays at the top of the window while the page scrolls.
- **Every section is a panel,** with its title in capitals on the right of a bar across
  its top, as on the Activity page.
- **Two columns, on a wide screen:** Now beside Last handoff, then Slices beside Epics.
  Below about 72rem of width each pair is one column. The page is wider than other
  pages, about 86rem at most. In the panels of two columns the first column of a table
  and a mark do not wrap.
- **The sessions found dead** stay in the panel Now, after its table, as before.
- **The last handoff is a card,** as a session's card on the Activity page with a grey
  edge: its head is "Session 26", "handed off at" and the time as an amber clock. Under
  it Done, Left and Learned as before, each name a small label in capitals.
- **Open is one table:** Id, Kind, Title once at its top, and each group a row across the
  three columns with the group's heading as before: "Slice 6: You see…", linked, and "In
  no slice: 12 work items" last.
- **A completion bar,** in Slices and in Epics, has its share inside it, in white:
  "66%". The share is the work items done times 100 divided by all, rounded down, so
  only all done reads 100%. "6 of 9" follows the bar, small and muted. A slice with no
  work items reads "no work items", with no bar, as before. The fill is dark enough for
  the share to stand at 7 to 1.
- **The bar's green rises with the share,** in four steps: under 34%, 34% to 66%, 67% to
  99%, and 100%, from a dim green to the brightest, with its rim brighter at each step.
  Only 100% has the full green rim and the glow. Added at the human's word, while it
  was built.

*On the Slice page, since AP-136*

Settled on 2026-12-06, with AP-136, at the human's word, on a sample the human agreed.
The sample is [samples/slice-look.html](samples/slice-look.html), made from the real
page of slice 15. Its spacing, sizes and colours are the rules; this part has only what
the sample cannot show. The page shows what it showed before, from the same answer of
the API. Where this part differs from "The Slice page" in
[epics and slices](epics-and-slices.md), this part holds. The Epic page stays as it is
until AP-137.

- **The head,** as the Project page's: on the left the project's name, linked to the
  Project page, its key as a small grey tag, then "/ Slice 15". On the right "As of",
  the time as an amber clock, and "· reload to see it now", with the same text under the
  pointer as on the Project page. The link "AP" above the title goes. The head stays at
  the top of the window while the page scrolls.
- **Under the head, one line:** the slice's title on the left; on the right its state as
  a mark, the completion bar of the Project page with its share inside and its four
  steps, then "6 of 9 work items done". A slice with no work items has no bar and reads
  "no work items".
- **Then two columns on a wide screen,** one column below about 72rem, as on the Project
  page, and the page as wide:
  - **"What it is",** a panel with the description shown in parts, as the Item page
    shows a work item's: its first line in bold, then each label, such as "You get",
    "Done when" and "More", as a small label in capitals, a list as a list, and "More"
    last and muted. An empty description reads "No description.", as before.
  - **"Work items",** a panel with "6 of 9 done" after its title, and the table as
    before. In it the id, the marks, the epic and the headings do not wrap.
- **History** is a panel across the page, with its table as before, and three things
  more, all from the same answer. Added at the human's word, while it was built.
  - **A line of another day** than the answer's `asOf` has its date before the time:
    "2026-12-05 18:49:58", as in the Project page's Recent sessions. A line of that day
    keeps the time alone.
  - **A work item named in a line** is followed by its title, muted, in brackets:
    "placed AP-105 (The portal is connected to your Telegram account with one command)
    in it". The title comes from the answer's `items`; a work item that is not in it,
    such as one moved out since, has its id alone.
  - **An edit of the title** names the new title: `changed the title to "…"`, and with
    the description too, `changed the title to "…" and the description`. An edit of the
    description alone reads "changed the description", as before.
- **The tab's title,** the page of a slice the project does not have, and every other
  word of the tables stay as they are.

*On the Epic page, since AP-137*

Settled on 2026-12-06, with AP-137, at the human's word, on a sample the human agreed.
The sample is [samples/epic-look.html](samples/epic-look.html), made from the real page
of epic 11; `#open` at the end of its address shows the list of epics open. Its spacing,
sizes and colours are the rules; this part has only what the sample cannot show. Where
this part differs from "The Epic page" in [epics and slices](epics-and-slices.md), this
part holds.

- **The Slice page's form holds,** with "Epic" in place of "Slice": the head, the line
  under it with the title, the state, the bar and "8 of 15 work items done", two columns,
  and History across the page with its three additions of AP-136: the date on another
  day, the work item's title, and the new title of an edit.
- **The left panel is "What it is for".** An epic's description has the labels `You
  get:`, `Goals:` and `More:`, and each is shown as a label, "Goals" as a list.
- **The head names the epic with a control of three parts,** after "Agents Portal AP /":
  - **‹** links to the epic before, and **›** to the epic after, in the order of their
    numbers. Under the pointer each says where it leads: "Epic 10: How this build
    works". With no epic before, or after, its arrow is greyed and links nowhere.
  - **"Epic 11 ▾"** opens a list of every epic of the project, in the order of their
    numbers: "Epic 3", the title, the state as a mark, and its bar with its share, in
    the four steps, or a muted "no work items" for an epic with none. Each line links
    to its Epic page. The epic of the page is marked. A
    second click closes the list. It opens without a script.
  - **The list of epics comes from `GET /projects/{project}/epics`,** which the page
    reads beside the epic's own answer. That address exists already; nothing in the API
    changes.
- **In the Work items table, the kind and the status are pills:** a filled pill of one
  width, centred across and up and down in its cell, with a symbol before the word.
  Kind: "◆ feature" blue, "▲ defect" red, "■ task" violet. Status: "✓ done" green, "◐
  started" amber, "○ open" grey, and "archived" grey as open, with no symbol. The colours are those of
  "The look". Each row has a strip on its left edge in its status's colour, and open's is
  the colour of lines. AP-140 brings the pills to the other pages.
- **The tab's title,** the page of an epic the project does not have, and every other
  word of the tables stay as they are.

*The Slice page's control, since AP-141*

Settled on 2026-12-06, with AP-141, at the human's word: the Slice page gets the Epic
page's control, as "On the Epic page, since AP-137" has it, with "Slice" in place of
"Epic". No sample of its own: the Epic page's holds.

- **The order is the slices' own,** as `GET /projects/{project}/slices` answers it and
  as the Project page lists them, not the order of their numbers: in this build slice 14
  comes after slice 5. ‹ links to the slice before in that order, › to the one after,
  and the list keeps that order.
- **Under the pointer** an arrow says "Slice 5: You see a project's slices on its page,
  each with how far it is".
- **The list's lines** are "Slice 15", the title, the state as a mark, and its bar with
  its share, or a muted "no work items". The slice of the page is marked.
- **The list of slices comes from `GET /projects/{project}/slices`,** which the page
  reads beside the slice's own answer. That address exists already.
- **Nothing else on the Slice page changes.** Its Work items table keeps its marks until
  AP-140.

*On the Item page, since AP-135*

Settled on 2026-12-06, with AP-135, at the human's word, on the sample
`docs/design/samples/item-look.html`. What the page shows and its order stay as "The Item
page at a glance" has them; only the form changes.

- **The head** is that of the other pages: "Agents Portal", the key, " / ", then on the
  same line the slice and the epic as the first line had them, without the key again;
  the clock on the right.
- **The title line** is the id, muted, and the title, with the kind and the status as
  pills on the right.
- **The figures** are tiles, in the order and with the words they had.
- **Every section is a panel,** its title in the bar, with its count. The closing note
  keeps its green edge. Description and Closing note stand side by side, and so do Notes
  and Findings; the other sections take the page's width.
- **Left as they are:** the commits' states and every other mark that is not the work
  item's kind or status, and the History table.

*On the Quality page, since AP-134*

Settled on 2026-12-06, with AP-134, at the human's word, on the sample
`docs/design/samples/quality-look.html`. What the page shows and its order stay as "The
Quality page, exactly" has them; only the form changes.

- **The head** is that of the other pages: "Agents Portal", the key, " / Quality", and
  the clock on the right.
- **The periods,** Last 7 days, Last 30 days and Everything, are one switch on the right
  of the line "Quality", the current one lit. Each other one is a link. "Since …", muted,
  stands just before the switch, where "The Quality page, exactly" had it after the
  periods.
- **The figures** are tiles, in the order and with the words they had. The lines under
  them stand in one tinted box.
- **Every section is a panel,** its title in the bar, each the page's width. A section's
  parts, such as Suggestions and Kinds of fault, keep their headings, as small labels.
- **Trends:** its three charts stand side by side, each in a card of the same height,
  and Each week under them. In each card the title, its sentence and its legend are at
  the top, and the chart sits at the bottom, so the three charts share one base line.
- **Faults caught:** the column Found by is one line: a bar cut in the share of each
  finder, in its mark's colour, then each finder's mark with its count, side by side.
  The table is as wide as it needs, not the page's width.
- **Faults by work item:** a work item not done yet shows its status as a pill, in the
  column Done.
- **No table is wider than the page,** and an id does not break across lines.

*Sorting the Quality page's tables, since AP-147*

Settled on 2026-12-06, with AP-147, at the human's word, on the sample
`docs/design/samples/sorting-look.html`. It is the first behaviour of a page that needs a
script; without the script, the tables read as before.

- **Every table of the Quality page** sorts by any of its columns, with more than one
  row to sort.
- **A click on a column's title** sorts by it, a second click reverses the order, and a
  third goes back to the page's own order. Clicking another column starts again with it.
- **The first order** is from small to large: a number, money, a length or a share from
  the least, a time from the earliest, a word from A.
- **The real value is sorted, not the text shown:** "1 h 16 min" as a length, "$12.64"
  as money, "under 1%" below 1%, an id by its number, a time of today after every date
  before it. The page gives each cell its value; the script does not read the text.
- **"no data", "unknown" and an empty cell go last,** whichever way the column is
  sorted. A work item not done yet sorts in the column Done as later than every time.
- **A column with nothing to sort by,** such as Found by, whose bar and marks repeat
  other columns, has no ↕ and no pointer, and a click on it does nothing.
- **A column's title may wrap** as before; the mark stays with its last word.
- **A row such as "All" or "Total"** stays at the bottom.
- **The marks:** every title has a muted ↕; the sorted column's title is lit, in the
  colour of links, with ▲ or ▼. The pointer over a title says "Sort by" and its name.
- **Nothing is kept:** a reload, or another period, shows the page's own order.

*Kind and status pills on other pages, since AP-140*

Settled on 2026-12-06, with AP-140, at the human's word. The pills and the row strip are
those of "On the Epic page, since AP-137", and its sample shows them.

- **The Slice page's Work items table** gets them as the Epic page's has them: the kind
  and the status as pills, and each row a strip in its status's colour.
- **The Project page's tables Started, Open and Recently done** get a kind pill in their
  column Kind. They have no status column and no strip: each holds one status only.
- **The Quality page:** the column Kind of "By kind of work" gets kind pills, and the
  column Status of Defects gets status pills, with each row a strip in its status's
  colour.
- **On the Quality page a pill is as wide as its word,** not of the fixed width of the
  Epic page, and its strip takes no width: its tables are wide, and the pills must not
  push them past the page.
- **Left as they are:** the marks in the Item page's head, until AP-135; the kind beside
  a title on the Activity page, a mark beside text; and every mark that is not a kind or
  a status, such as who found a fault, or a slice's state.

**The Quality page, exactly**

Settled on 2026-12-06, with AP-20. It is the page of "3. Quality" above, built to "The
look". The rules of the Item page for money, for a length of time and for the line that
says when the page was loaded hold here too. Where this part says more than "3.
Quality", or differs from it, this part holds.

*Its address and its period*

- **Its address** is `/projects/{project}/totals`: the REST address without `/api`, as
  every page's is. The page is named Quality, and its address is not. It is made from
  `GET /projects/{project}/totals` alone: [the API](api-and-mcp.md), "The `totals`
  address".
- **The period** is everything with no `days`, the last 7 days with `?days=7` and the
  last 30 days with `?days=30`. The page hands `days` to the REST address as it came.
- **Any other `days`,** an empty one too, is refused by the page before it reads
  anything, as the REST address refuses it before it looks for the project. The page
  has the status 400, the tab's title and the heading "No such period", the line "The
  Quality page shows the last 7 days, the last 30 days or everything.", and the three
  links of the period, as below, none of them plain. It has no first line with the
  project's key, and it is the same for a project that does not exist: each of its
  links then leads to the page of the next rule.
- **A project that does not exist,** with a `days` that is not refused, gets the page
  that the Project page gives for one, with 404.
- **The tab's title** is the project's key and "Quality", such as "AP Quality".
- **The portal of the tests** shows its times in `UTC`, and its record's clock has no
  time zone, which is `UTC` too.

*The head*

- **The first line** is muted and small: the project's key, linked to the Project page.
- **The heading** is "Quality".
- **Under it, muted,** the sentence that says when the page was loaded, from `to`,
  worded as on the Item page.
- **Then the period, on one line:** "Last 7 days", "Last 30 days" and "Everything", in
  that order. The one the page shows is plain text in semi-bold, and the other two are
  links to the page of that period. With a period that has a start, the line goes on,
  muted: "Since " and the time of `from`, written as the pages write a time, such as
  "Since 2026-11-29 12:10:00". The date is always there: the answer cannot give a
  `from` on the day of the answer.
- **The Project page links here.** In its head, after the paragraph of the link "AP
  Activity", stands a paragraph of its own with the link "AP Quality", with the
  project's key, to the page of everything. No other page links to this page. Since
  AP-242 this no longer holds: the Project page's head has no such link, and every page
  of a project links here from its row of links, as "Quality": "The row of links
  (AP-242)" above.

*The figures*

A row of figures follows the head, in the form of the Item page's: a large number over
its words, the number in the colour of text and the words muted. All seven are always
there, in this order:

| Words | Number |
| --- | --- |
| "tokens" | The tokens of `usage`, all four kinds added up, written as every page writes a count of tokens, with the kinds shown under the pointer. It is the one count of tokens on the page with its kinds under the pointer: every other is a plain count. |
| "cost (estimate)" | The money of `usage`. |
| "working time" | `time.workingMs`, as a length. |
| "waiting" | `time.waitingMs`, as a length. |
| "work items done", or "work item done" for one | `itemsDone`. |
| "defects found", or "defect found" for one | `defectsFound`. |
| "faults caught", or "fault caught" for one | `faultsCaught`. |

- **A figure of nothing is written as it is:** "0", "$0.00" and "0 s". The page does not
  tell time with no reports from no time: that comes with AP-9, time without reports
  reads "no data".
- **No number here has a colour of its own.**

*The lines under the figures*

Five lines follow, as a list, in this order. Each starts with its name and a colon, and
each ends with a full stop, in every one of its forms, as the Item page's line of rework
does: "Rework, at least: none recorded." The forms below are written without it.

- **"Caught in review:"** the share caught, then its counts: "96%, 492 faults caught and
  18 defects found", with "1 fault caught" and "1 defect found" for one. The share is
  `faultsCaught` over `faultsCaught` plus `defectsFound`, in whole percent. When both are 0 the line reads "Caught in review:
  nothing found yet"
- **"Fixing defects:"** "8% of the working time on work items, 1 h 2 min on 12
  defects". The share is `time.defectWorkingMs` over `time.workingMs` minus
  `time.unassignedWorkingMs`, in whole percent. The length is `time.defectWorkingMs`,
  and the count is `defectsWorkedOn`, with "1 defect" for one. When what the share
  divides by is 0 the line reads "Fixing defects: no working time on work items"
- **"Rework, at least:"** the tokens, the money and the working time of `rework`, worded
  as the Item page's line of rework: "12,345 tokens, $14.15 (estimate), 35 min of
  working time", or "none recorded" with no usage and no working time.
- **"Not assigned to a work item:"** the tokens and the money of `unassigned` and the
  length `time.unassignedWorkingMs`, worded as the line of rework, and "none recorded"
  in the same case.
- **"The portal's own share:"** "0.02% of the tokens (estimate), 523 calls", from
  `overhead`: its `estimatedShare`, in percent with two decimals, both always written,
  such as "1.50%", and its `calls`, with "1 call" for one. The share can be above
  100%, and is written as it is. With no calls the line reads "The portal's own share: no calls"
  When `overhead` has no `estimatedShare`, which is when the period has no usage, the
  line has the calls alone: "The portal's own share: 523 calls". A share above 0 that
  rounds to 0.00 reads "under 0.01%", as money under a cent does.
- **A percentage is rounded** as the Item page rounds a share: to the nearest, a half
  upward, and a half is a half as a human reads it.
- **A whole percentage above 0 that rounds to 0 reads "under 1%",** here and in every
  table of the page.
- **Counts are written with their thousands separated,** as tokens are.
- **"tokens" has no form for one:** "1 tokens", as on the Item page. It is so in the
  lines, under the pointer of a bar and in the line of a chart's scale.

*The sections*

Six sections follow, in this order: By kind of work, model and effort; Agents; Faults
caught; Finders; Defects; Trends. Since AP-55 they are seven: Faults by work item
stands after Finders and before Defects. Since AP-128 they are eight: Retrospectives
stands after Faults by work item and before Defects, and is the one section, beside
Trends, that is not a single table: [the retrospective](retrospective.md), "The Quality
page and the feed, first part (AP-128)", has it. Each is always there, and each but Trends is a
table. One with no row has its heading and one line in place of the table, as said
below. Figures stand right. A cell with nothing to say is empty, unless it is said
otherwise.

- **Model and effort** is one cell wherever a table has it: "claude-opus-5-5, medium",
  or "claude-opus-5-5" with no effort. With no model it reads "no data", muted, in
  every table: nothing was reported that a model could be chosen from. The one case
  with an empty cell is a row of Faults caught or of Finders whose name is `human`.
- **Who** is a mark wherever a table names an agent: "main", a sub-agent's type or name
  as it is recorded, or "sub-agent" for the sub-agents with no type, in the colours of
  "The look".
- **Muted and semi-bold are style,** and no test pins them. A mark is pinned as the
  tests of the marks pin one, and a link by its text and its target.

*By kind of work, model and effort*

One row for each entry of `rows`, in its order. With none: "No work item was marked done
in this period."

| Column | What it holds |
| --- | --- |
| Kind | The kind, as a mark. |
| Model and effort | As above. When `mixedItems` is above 0, "2 mixed" follows on a line of its own, muted. |
| Items done | `itemsDone`. |
| Tokens | The four kinds added up, and under it, muted, the average: "246,913 per item". A sum of 0 reads "no data", muted, with no average. |
| Money (estimate) | `costUsd`, and under it, muted, the average: "$6.86 per item". When the row's tokens are 0 it reads "no data", muted, with no average. |
| Working time | `workingMs`, and under it, muted, the average: "4 min per item". A length of 0 reads "no data", muted, with no average. |
| Elapsed, per item | `elapsedMs` over `itemsDone`, as a length. |
| Defects caused | `defectsCaused`, with its thousands separated as every count, and under it, muted, "0.20 per item". |

- **An average** is the figure over `itemsDone`. Tokens are rounded to the nearest
  whole. Money is written as money and a length as a length, from the average not
  rounded. Defects per item have two decimals, both always written, rounded as a
  percentage is.
- **`itemsDone` of 0 is a case the answer cannot give:** a row is there for a work item
  marked done. For it the page writes no average: the cells have their first line
  alone.
- **A row of work items with no report** has no tokens, no money and no working time,
  and they read "no data", since missing data is not zero. Its elapsed time and its
  defects caused are known, and are written.

*Agents*

The section of "Sub-agents" above. It is headed "Agents", since the main agent has rows
in it. One row for each entry of `agents`, in its order. With none: "No agent reported
in this period."

| Column | What it holds |
| --- | --- |
| Agent | Who, as a mark: "main" for a row with `main`, the text of `subAgentType`, or "sub-agent" for a row with neither. |
| Model and effort | As above. |
| Runs | `runs`. |
| Tokens | The four kinds added up. |
| Money (estimate) | `costUsd`. |
| Share of money | `costShare` in whole percent, such as "37%". Empty when the row has none. |
| Working time | `workingMs`. |
| Share of working time | `workingShare` in whole percent. Empty when the row has none. |

- **A share has no bar here,** unlike the Item page's.
- **A type of sub-agent that is the text `main` or `sub-agent`** has the mark of that
  word, and after it, muted, "a sub-agent's type", so that its row is not taken for the
  main agent's or for the row of the sub-agents with no type.

*Faults caught*

One row for each entry of `faultsBy`, in its order: whose work the faults were in. With
none: "No fault was caught in this period."

| Column | What it holds |
| --- | --- |
| Counts against | Who, as a mark. |
| Model and effort | As above: "no data" with no model, and empty for `human`. When `mixedFindings` is above 0, "2 mixed" follows on a line of its own, muted. |
| Faults caught | `faultsCaught`. |
| Found by | Each entry of `foundBy`, in its order, on a line of its own: who, as a mark, a space and its `count`, such as "reviewer 84". |

*Finders*

One row for each entry of `finders`, in its order. With none: "Nothing was found in this
period."

| Column | What it holds |
| --- | --- |
| Found by | Who, as a mark. |
| Model and effort | As in Faults caught, with `mixedFindings`. |
| Faults caught | `faultsFound`: the faults this finder caught. |
| Findings rejected | `findingsRejected`. |
| For later | `findingsForLater`. Since AP-56. |
| Share rejected | `findingsRejected` over `faultsFound` plus `findingsRejected`, in whole percent. Since AP-56, over those two plus `findingsForLater`. |

- **The column is "Faults caught", as in the section before it,** so that one count has
  one name on the page. [Review findings](review-findings.md) and the answer call it
  the faults found.
- **A sum of 0 under the share rejected is a case the answer cannot give:** a row is
  there for a finding. For it the cell is empty.
  Since AP-56 the sum has the findings for later too.

*Faults by work item*

Added on 2026-12-06, with AP-55. One row for each entry of `faultsByItem`, in its order:
the work items in the order they were marked done, and those not done after them.
[Review findings](review-findings.md), "Faults by work item (AP-55)", has the answer.
With none: "No fault was caught and no finding was rejected in this period."

| Column | What it holds |
| --- | --- |
| Id | The id, linked to its Item page. |
| Title | The title. When `findingsBefore` is above 0, a line of its own follows, muted: "1 more finding before this period" or "3 more findings before this period", the count with its thousands separated. |
| Done | `doneAt`, as the pages write a time. For a row with no `doneAt`, the row's `status` as a mark: "open", "started" or "archived". |
| main | How many faults of the row count against `main`: the `count` of the entry of `faults` with that name, and 0 with no such entry. |
| One column for each other name | The same, for that name. |
| Findings rejected | `findingsRejected`. |

- **The columns of names** are `main`, always, and then one for each other name that
  an entry of `faults` of any row has, in the order of the names as text is ordered in
  the answer: `Reviewer` before `developer`. `human` is such a name, and so is `Main`,
  which is not `main`: names are compared exactly. A name in no row of the period has
  no column.
- **The head of a column of a name** is who, as a mark, and nothing else, standing
  right as the head of every column of figures. The other heads are words. No table's
  head held a mark until now: the head of a column, which was text, may now be a mark.
- **A count is a figure and stands right,** with its thousands separated as every
  count. A count of nothing reads "0": it is known, and is not missing data.
- **A row with `doneAt` shows the time and not its status,** which is `done` for each
  such row.
- **The last row is the sums,** when there is at least one row. It is a row of cells
  in the table's body, as the rows above it: "All" in Id, as words and no link; the
  count of the rows above in Title, as "1 work item" or "1,204 work items", with its
  thousands separated, and no line on findings before the period; an empty cell in
  Done; and in each column of a count the sum of the rows above. Its sums of the
  columns of names add up to the figure "faults caught" of the page's head.
- **The table has no limit of rows,** and no chart.
- **A finding for later is not in this section:** Finders has it.

*Defects*

One row for each entry of `defects`, in its order. With none: "No defect was found in
this period."

| Column | What it holds |
| --- | --- |
| Id | The id, linked to its Item page. |
| Title | The title. |
| Status | A mark. |
| Found | `foundAt`, as the pages write a time. |
| Cause | The cause's id, linked to its Item page, a space and its title. "unknown" for a defect with no `cause`, done or not, as on the Item page. |
| Cause's model and effort | As above, with "mixed" on a line of its own, muted, when `causeMixed` is there: "no data" for a cause with no `causeModel`. Empty for a defect with no `cause`. |
| Lived | `time.livedMs`, as a length. Empty when the row has none. |
| Working time | `time.workingMs`, as a length. A length of 0 reads "no data", muted. |
| Found to done | `time.elapsedMs`, as a length. Empty for a defect that is not done. |

- **How long a defect took to fix** is shown both ways, which the API left to this page:
  the working time inside its claims, and the time from when it was found to when it
  was marked done.
- **A working time of 0 reads "no data" also for a defect that was never claimed,**
  where the Item page reads "never claimed": the row does not say whether the defect
  was claimed.

*Trends*

Three charts, then a table. Each chart has one place for each entry of `weeks`, the
oldest at the left, and the charts and the table follow the period, as every figure of
the page does.

| Chart | Its bars, for each week |
| --- | --- |
| Tokens | One: the four kinds of tokens added up. |
| Time | Two: "working", `workingMs`, and "waiting", `waitingMs`. |
| Defects and faults | Two: "defects found" and "faults caught". |

- **A bar's height** is its figure over the largest figure of its chart, of both kinds
  of bar, in percent, rounded to one decimal as a percentage is, and written without a
  decimal of 0: "50%" and "37.5%". A figure of 0 has a bar of the height "0%", and its
  place stays. A figure above 0 has a height of "1%" at least, so that a small week
  beside a large one still shows. The height is written in the bar's `style`, as
  `height: 37.5%`, and a test pins it there.
- **Under each week's bars** stands the date of the week's Monday in the portal's time
  zone, such as "2026-11-30", muted.
- **A bar says what it is under the pointer:** "Week of 2026-11-30: 578,727,487
  tokens", "Week of 2026-11-30: 13 h 6 min working", "Week of 2026-11-30: 2 h 26 min
  waiting", "Week of 2026-11-30: 18 defects found" and "Week of 2026-11-30: 492 faults
  caught", with "1 defect found" and "1 fault caught" for one.
- **Under each chart's heading, one line, muted, says its scale:** "The tallest bar is
  578,727,487 tokens.", "The tallest bar is 13 h 6 min." and "The tallest bar is 492."
- **A chart with every figure at 0** has its heading and the line "Nothing in this
  period." in place of its bars, of the line of its scale and of its legend.
- **A chart of two kinds of bar has a legend** under its heading: a small square in the
  colour of each kind, and its word. The first kind is blue, `#338ced`, and the second
  orange, `#e76624`. The one kind of the chart of tokens is blue. The two were checked
  against the page's colour, also for a reader who does not tell red from green. They
  are the colours of bars only: every word and figure of a chart is in the colour of
  text or muted.
- **The charts are drawn by the page itself,** with no script and nothing loaded from
  elsewhere.
- **The table "Each week"** follows the charts, one row for each entry of `weeks`, the
  oldest first: Week of, Tokens, Money (estimate), Working time, Waiting, Defects found,
  Faults caught. Week of is the date of the Monday, as under the bars. It is always
  there, since `weeks` has at least one entry.

*What is not on the page*

- **`findingsRejected` of the whole period** has no line of its own: Finders has it for
  each finder. Since AP-55 the last row of Faults by work item has it, when that
  section has a row.
- **Faults by work item, since AP-55, does not say** how large a work item was, on
  which model a name worked, in which session, or of which kind a fault was: a rule
  left open or a fault in code. Since AP-125 a finding can be under a kind, and since
  AP-128 the kinds are counted over everything in the section Retrospectives.
- **`from` and `to`** are in the head only.
- **Nothing updates itself,** and nothing is sorted or filtered on the page. Since
  AP-128 the table of kinds of fault is the one exception: it is ordered by name.
- **The rows are not a ranking,** as [review findings](review-findings.md) says: they
  stand in the order of the answer.

*What the tests pin*

The words and the figures of the page are pinned: the head, each figure and its words,
each of the five lines, the columns of each table and the cells of a row, the line of
each empty section, each bar's text under the pointer and its height, the line of the
scale, the legend's words, and the links. The colours, the sizes, what is muted or
semi-bold, and the form of a chart but for a bar's height, are style, and are not
pinned.

Tests of the page, in a new file `test/pages/quality-page.test.ts`, on answers of the
real address, from a portal of the tests:

- the address answers 200 with the tab's title, the heading, the first line with its
  link and the sentence that says when it was loaded;
- the three periods: each shows its own name plain and the other two as links, and a
  period with a start says "Since" and its time, with the date when that is another
  day;
- `?days=14` and `?days=`: 400, the heading and the line, and the three links;
- a project that does not exist: 404 with no `days` and with `?days=7`, and 400 with
  `?days=14`;
- the Project page has the link "AP Quality" in a paragraph after that of "AP
  Activity";
- a project with nothing: each of the seven figures with its words, each of the five
  lines in its form for nothing, the line of each of the five empty tables, and since
  AP-55 of the sixth, each chart
  with "Nothing in this period.", and the table "Each week" with its one row;
- each figure for one and for many: "work item done" and "work items done", and so for
  defects and faults;
- each of the five lines with figures: the two shares with their counts, "1 fault
  caught and 1 defect found", "1 defect" and "2 defects", rework and what is not
  assigned, "1 call" and "523 calls", and the portal's share with two decimals;
- the edges of the lines: "Fixing defects: no working time on work items" on a page
  whose other figures are not 0, the portal's share with calls and no usage, "under
  0.01%", a share that is exactly a half, "under 1%", and a count of a thousand or
  more that is not of tokens;
- By kind of work, model and effort: a row with each column, the averages, "2 mixed",
  and a row with no model, with "no data" in four cells and its elapsed time and its
  defects caused written;
- Agents: a row of the main agent, of a type of sub-agent and of the sub-agents with no
  type, each column, a row with no model, a row with no share, a share of "under 1%",
  a type that is the text `main`, and one that is the text `sub-agent`;
- Faults caught and Finders: a row with each column, a row with no model, a row of
  `human`, a row with "mixed", two finders in one cell, and the share rejected;
- Faults by work item, since AP-55, in a new file
  `test/pages/quality-faults-by-item.test.ts`: on an answer of the real address, a done
  work item with faults against `main` and `developer` and a rejected finding, with each
  column, the link of the id and the time in Done; a started work item, with the mark
  of its status in Done, after it; the heads of the table, with the marks of the two
  names; a row with a 0 under a name it has no fault against; the last row with "All",
  "2 work items" and each sum; and with `?days=7`, a work item whose findings are all
  from before the seven days is not in the table. On answers written by hand: one row
  alone, with "1 work item"; rows with only rejected findings, where `main` is the one
  column of a name and reads 0; the names `Main`, `Reviewer`, `developer`, `human` and
  `main`, whose columns stand as main, Main, Reviewer, developer, human, each with its
  own count; a row with `findingsBefore` of 1 and one of 3, each with its line under the
  title, and a row of 0 with none; an open and an archived row
  with no `doneAt`, each with its mark; a count of a thousand or more; and the section stands after Finders and before
  Defects. The helpers of `test/pages/quality-portals.ts` read the cells of a table's
  body and no head: the developer adds one that reads the heads of a table, a mark as
  its text and its class;
- Defects: a defect with a cause and one with none, one done and one not, the mark of
  its status, "Found" with its date, the cause's model with "mixed", a cause with no
  model, "Lived" with a length and empty, a working time of 0, and the links of the id
  and of the cause;
- Trends: one week and three weeks, a week with nothing between two, the height of a
  bar that is half of the tallest, a bar of "1%", a chart whose tallest bar is of its
  second kind, the text under the pointer of each of the five kinds of bar, the three
  lines of the scale, the two legends, a chart of two kinds with nothing and no
  legend, and the rows of "Each week";
- with `?days=7`: a figure, a row of a table and a week from before the seven days are
  not on the page.

What the helpers of the tests lack, and the developer adds: a sub-agent's request with
a type and with none, since `test/telemetry/batches.ts` makes the main agent's requests
only; a second Claude Code session id beside `FIXTURE_SESSION_ID`; and a recorded call
of a tool of the portal, for the portal's own share. Where a case cannot be made
through the portal of the tests, such as a row with no `itemsDone`, the test hands the
page's own code an answer written by hand.

One older test breaks: in `test/pages/project-page.test.ts`, "the head has the name and
the key, when the page was loaded, the Activity page and the counts", which reads the
paragraph of "AP Activity" followed at once by the figures. It gains the paragraph
of "AP Quality" between them.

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
  | A session told the human something. Added with AP-294. | message | amber |
  | Anything else: a work item created, released, edited, placed or given a note, a slice created or edited, the slices put in order, an epic created or edited, and since AP-26 work items put first in the open work, and since AP-27 a work item archived or brought back, and since AP-108 Telegram turned on or off, and since AP-128 findings sorted into kinds of fault, and since AP-142 a suggestion made or its state set, and since AP-225 the clone made known, and since AP-227 a worktree made, brought up to date or removed | change | grey |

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
    length of time from its `startedAt` to the answer's `asOf`. Since AP-158, from its
    `startedAgainAt` when it has one: a sub-agent at work again after its end.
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
- **A sub-agent sent back** has a line for each of its ends, and while it is at work
  again a line for its start again. Since AP-158: "A sub-agent at work again after its
  end" in [capture](capture.md) says from when each end's "ran for" counts.
- **The feed's 50 lines are counted after this,** so a finished sub-agent takes one of
  them, not two, and since AP-158 one for each of its ends when it was sent back.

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

Five kinds of entry, seven since AP-142, have a second line under their sentence, in the same cell of the
column "What happened":

| Entry | The second line | It needs |
| --- | --- | --- |
| `note-added` | the excerpt of `text` | `text` |
| `finding-recorded` | "found by reviewer, counts against main:", then the excerpt of `text`. Since AP-56, a finding for later reads "found by reviewer, for AP-33:", then the excerpt, from `text`, `foundBy` and `forLater` | `text`, `foundBy`, `countsAgainst`, or since AP-56 `forLater` in its place |
| `finding-rejected` | "found by reviewer:", then the excerpt of `text` | `text`, `foundBy` |
| `finding-withdrawn` | "found by reviewer:", then the excerpt of `text` | `text`, `foundBy` |
| `session-handed-off` | the excerpt of `done` | `done` |
| `suggestion-made` | since AP-142, the excerpt of `text` | `text` |
| `suggestion-state-set` | since AP-142, with `why`: "why:", muted, then the excerpt of `why`; none with `commit` | `why` |

- **"reviewer" and "main" stand for the entry's `foundBy` and `countsAgainst`,** written
  as they were recorded. They are plain words here, not marks as on the Item page.
- **The closing note of a work item is a note,** so its line shows its first line too.
- **The excerpt of a text** is worked out in these steps, the same for all five, and since AP-142 for all seven:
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
  link to GitHub".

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
  `countsAgainst`, and a handoff's entry with no `done`: the sentence alone. Since AP-56
  that is a `finding-recorded` entry with neither `countsAgainst` nor `forLater`. So are a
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

**The section "Work"**

Settled on 2026-12-06, with AP-40, the Activity page as a live dashboard, at the human's
word and on a sample: the page showed the sessions and what happened, and no view of the
work itself. A work item was on it only while a session held it, or as a line of the feed.
[The API](api-and-mcp.md), "What `activity` says of the work", has the keys.

*Where it stands*

- **The section stands directly above the heading "Sessions",** under whatever the page
  has above that heading. It is always there, on the page of a project with no work item
  too.
- **It updates with the rest of the page,** every 5 seconds: it is inside the part of the
  page that the page's script puts in place.
- **Its parts, in this order:** the heading, the table of the work items under way, the
  work items finished today, and the line of the open work.
- **"Under way" is the section's word for the status started.** The mark of the status
  is not shown in it.
- **What the tests pin:** the words, each mark with its word and its colour, the links,
  what is muted, and the order of the parts and of the cells. No test pins a style.

*The heading*

- **With a started work item** it reads "Work" and a count:
  `<h2>Work <span class="count">4 under way, 3 of them held</span></h2>`. The first
  number is how many entries `work.started` has, and the second how many of them have
  `heldBy`. The words are the same for every number: "1 under way, 0 of them held".
- **With none** it is `<h2>Work</h2>`, and in place of the table one line:
  `<p class="muted">No work item is under way.</p>`. The two parts after it are there
  all the same.

*The table of the work items under way*

One row for each entry of `work.started`, in the answer's order. Its head is "Work item",
"Held by", "At work on it now" and "Last thing that happened":
`<thead><tr><th>Work item</th><th>Held by</th><th>At work on it now</th><th>Last thing that happened</th></tr></thead>`.

- **"Work item"** is the id in bold, linked to the Item page, then the kind as a mark,
  then the title:
  `<strong><a href="/projects/AP/items/AP-56">AP-56</a></strong> <span class="mark blue">feature</span> The title`.
  The title is escaped.
- **Under it, where the work item is,** as a second line in the same cell, when it is
  in a slice or in an epic:
  `<div class="said muted"><a href="/projects/AP/slices/15">slice 15</a>, The slice's title · <a href="/projects/AP/epics/11">epic 11</a>, The epic's title</div>`.
  The slice comes first. Between the two stands " · ", a space on each side. With a
  slice alone the line holds the slice alone, with an epic alone the epic alone, and
  with neither there is no second line. A title is escaped, and a link has no text under
  the pointer, since the title is written out. It is read from the entry's `slice` and
  `epic`. This is not the place as the feed writes it, "· slice 10 · epic 3": a row of
  this table has the room for the titles.
- **"Held by"** is "session 19", and under it for how long:
  `<td class="who">session 19<div class="said muted">for 14 min</div></td>`. The length
  runs from the entry's `heldSince` to the answer's `asOf`, by the rule for a length of
  time on every page. The session is not linked: sessions get their links with the
  Session page.
- **A work item that no session holds** reads
  `<td class="who"><span class="muted">not held</span></td>`.
- **"At work on it now"** lists the runs of the session that holds the work item that
  have not finished: of the session of `sessions` whose number is the entry's `heldBy`,
  each run with no `finishedAt`, in the order of its `runs`. Each is a line of its own,
  a `<div>`, in a cell of the class `who`.
  - **The main agent's run,** the one with no `subAgentId`, reads the mark "main" and
    when its last report came:
    `<div><span class="mark violet">main</span> last report 36 s ago</div>`. It has no
    "running for": it runs for the whole session, not for the work item.
  - **A sub-agent's run** reads the mark of its type, or "sub-agent" while the type is
    not known, then how long it has run and when its last report came:
    `<div><span class="mark blue">developer</span> running for 59 s, last report 7 s ago</div>`.
    The length is the one the table of runs writes for a running run, from `startedAt`
    to `asOf`, and "0 s" when the start is after `asOf`. Since AP-158, from
    `startedAgainAt` when the run has one.
  - **The marks are those of a run on the Item page:** main violet, developer blue,
    reviewer amber, tester green, and any other name grey, "sub-agent" and "Explore"
    included.
  - **A run with no report,** which has no `lastReportAt`, reads "no data" in place of
    "last report … ago": `<span class="mark violet">main</span> no data` for the main
    agent, and "running for 59 s, no data" for a sub-agent. The second the answer
    cannot give: a sub-agent's run begins with its first report.
  - **A sub-agent that never reported its end** is listed for as long as its session
    holds the work item, with a "running for" that grows. "What 'live' cannot show"
    above has why.
  - **With no such run** the cell reads `<span class="muted">none</span>`: for a work
    item that is not held, for a session with no runs, for one whose runs have all
    finished, and for a `heldBy` that names no session of `sessions`. The last three the
    answer cannot give: a live session has the run of its main agent, which does not
    finish, and a work item is held by a live session only.
- **"Last thing that happened"** is made from the entry's `last`: how long ago, a muted
  "·", who, the mark of the feed for what happened, and the sentence:
  `<span class="time">3 min ago</span> <span class="muted">·</span> session 19 <span class="mark red">finding</span> recorded a finding`.
  - **How long ago** runs from the `at` of `last` to `asOf`.
  - **Who** is "session 19" when `last` has a `session`, and "an API caller" when it has
    none, as in the feed.
  - **The sentence** is the one the History of the work item's own page writes for the
    entry, which leaves the work item out: "claimed", "recorded a finding", "changed the
    description". The row names the work item already.
  - **A placing reads as History writes it too:** "placed it in slice 3", "moved it
    from slice 2 to slice 3", and the same for an epic. Since AP-60, each slice and
    each epic in it has its title under the pointer.
  - **Under it, the first words** of a note, of a fault, and of a finding that was
    rejected or withdrawn, as the feed writes them under its sentence, in the same
    cell. A handoff has first words in the feed and is never a work item's `last`.
  - **It has no place:** the first cell says where the work item is.

*The work items finished today*

- **With one or more** they are folded under one line with their count:
  `<details id="finished-today"><summary>23 finished today</summary>`, and "1 finished
  today" for one. The fold is closed when the page is opened, and one that the human
  opened stays open when the page updates itself, as a fold of finished runs does.
- **Inside the fold is a table** with the head "Finished at" and "Work item", and one
  row for each entry of `work.doneToday`, in the answer's order: the clock time of its
  `doneAt`, `<td class="time">13:07:55</td>`, then a cell written as the cell "Work
  item" of the table above, with its second line.
- **With none** there is no fold, and one line:
  `<p class="muted">No work item was finished today.</p>`.

*The line of the open work*

- **It counts the open work items and leads to the Project page:**
  `<p><a href="/projects/AP">26 open work items</a> <span class="muted">wait on the Project page.</span></p>`.
  The number is `work.open`.
- **With one** it reads "1 open work item" and "waits on the Project page."
- **With none** it is `<p class="muted">No work item is open.</p>`, with no link.

*What stays as it is*

- **The sessions, their runs and the feed** are as before. A session's line still names
  the work item it holds, and the feed still has its 50 lines.
- **The Project page** and its answer: its lists of started, open and recently done
  work are as before.
- **The Item page:** its History writes the sentences as before.
- **What a run's command was for is not shown.** The reports say which tool ran, not
  what it did.

*The cases the tests have*

- **The record, the last entry of a work item:** a work item created and then claimed
  has the claim as its last. A note added after has the note, with its text. It is found
  when more than 50 entries of other work items came after it. Of two entries of one
  moment it is the one recorded later. For every work item of a busy record it is the
  first entry of the whole feed that has it as `item`. An entry that names the work item
  as `cause` is not its last, and neither is the open work put in order nor a commit
  that names it. It has the title, the slice and the epic as they are now, after an
  edit of the slice's title too. A work item that was not asked for is not answered, and
  neither is an id of another project or an id that is no work item. Reading it adds no
  event.
- **The record, the work items done today:** one done today is answered with its
  `doneAt`, and one done the day before is not. They are in the reverse of the order they were done,
  two done at one moment too. In a time zone three hours
  behind UTC, one done at the first moment of the day is answered and one done a second
  before is not. A clock with no time zone counts the day in UTC. Twelve done today are
  all answered. An open and a started work item are not, and neither is one of another
  project done today. The day after, none is answered. Reading them adds no event.
- **The answer:** an empty project answers `work` as `{ started: [], doneToday: [],
  open: 0 }`. A started work item that a session holds has `id`, `kind`, `title`,
  `heldBy`, `heldSince` and `last`, and no `description`. One in a slice and an epic has
  `slice` and `epic`, each with `number` and `title`; one in a slice alone has no
  `epic`, and one in neither has neither key. One whose session handed off has neither
  `heldBy` nor `heldSince`, and neither has one whose session was found dead. One whose
  session came back and got it back has the `heldSince` of the new claim. One that is
  not held has `last` all the same. Two held work
  items are in the order of their sessions, whatever order they were created in, and a
  work item that is not held comes after them. An open, a done and an archived work
  item are not in `started`. `doneToday` has a work item done today with its `doneAt`,
  its `slice` and its `epic`, and not one done the day before. `open` counts the open work items
  and not an archived one. A project that does not exist is refused with 404, as before.
  The `Portal` of the tests runs in UTC, so the time zone of "today" is tested in the
  record alone. Reading `activity` adds no event. `GET /projects/{project}` answers its
  `startedItems` as before, with `slice` as a number and no `last`. Two reads
  of `activity` answer the same `feed`.
- **The heading:** one and many under way, with all, some and none of them held; none
  under way, with the line in place of the table.
- **A row:** the first cell with a slice and an epic, a slice alone, an epic alone and
  neither; a title with `<` and `"` in it, of the work item, of the slice and of the
  epic, is escaped. "Held by" for a held work item and for one that is not. "At work on
  it now" with the main agent alone; with a sub-agent of each of the four colours and of
  a type that has none; with a sub-agent whose type is not known; with a finished run of
  the same session, which is not listed; with a run of another session, which is not
  listed; with a main agent's run with no report; with a sub-agent's run
  with no report, which the answer cannot give; with a sub-agent whose start is after
  `asOf`, which reads "running for 0 s"; and "none" for a work item that is not held,
  and for the three cases the answer cannot give. "Last thing that happened"
  by a session and by an API caller; for a claim, a note with its first words, a fault,
  a rejection and a withdrawal with their first words, an edit, a placing in a slice and
  a placing in an epic; and with no place for a work item in a slice. The row has no
  mark of a status, and its session is not linked.
- **Finished today:** none, one and many; the fold's id, and no `open` on it; a row's
  clock time and its second line, with a slice and an epic.
- **The open work:** none, one and many.
- **The whole page:** the section stands above "Sessions" and inside `<main>`, the part
  the page's script puts in place. The page of a project with no work item has the
  heading, "No work item is under way.", "No work item was finished today." and "No
  work item is open." together. A real answer of the portal,
  with a work item claimed in a slice, a sub-agent at work and a work item finished
  today, makes the section with its row, its fold and its line. The feed's rows of that
  page are as they were.
- **The tests of before that change:** two compare a whole answer and gain `work`: in
  `test/api/activity.test.ts`, "a project with nothing in it answers empty lists", and
  in `test/api/activity-telegram.test.ts`, "with telegram, every other key of the
  answer is as it was". Two write an Activity answer by hand, which gains `work`: in
  `test/pages/feed-commits.test.ts`, the test of the 50 rows, and in
  `test/pages/time-text.test.ts`, "the Activity page shows its clock times in the time
  zone given". Since AP-106, the Telegram switch on the Activity page, a third does, in
  `test/pages/telegram-line.test.ts`, and its test of where the Telegram line stands
  has the section "Work" between that line and the sessions. A test that counts the rows
  that start with a time, `<tr><td class="time">`, as that one and one of
  `test/pages/activity-page.test.ts` do, stays as it is while its scene has no work
  item finished today: a row of "finished today" starts so too.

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
| "faults found", or "fault found" for one | How many findings count against someone. A rejected finding is not counted. Since AP-56, nor is a finding for later. | Always |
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
  handoff on the Project page stays as it is. Since AP-138 a path in either is linked:
  "A path in a text (AP-138)" has the rules.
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
- **Nothing else is read as a form.** An id in a text is text and is not linked. Since
  AP-138 a path is linked: "A path in a text (AP-138)" has the rules.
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
  of the alphabet. "Found by" counts every finding, rejected ones included, and since AP-56 the findings for
  later. "Counts
  against" counts the findings that count against that name.
- **A withdrawn finding is counted nowhere:** the answer's `findings` does not have it.
- **"rejected" is the last of the first half,** as a muted word and no mark, with the
  count of the rejected findings. With no rejected finding it is left out. With rejected
  findings only, the half reads "Counts against: rejected 2."
  Since AP-56, "for later" follows it, in the same form, with the count of the findings
  for later, and "rejected" counts the rejected ones only: [review findings](review-findings.md), "A finding for later (AP-56)".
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
  Since AP-56, a finding for later reads "for later: " there, muted, then the id of the
  work item it concerns, linked.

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
  a session's runs and a finding's sides as before. Since AP-20 the Quality page uses
  them too, in Agents, Faults caught and Finders: "The Quality page, exactly" above.
  Since AP-55 in Faults by work item too, as the heads of its columns of names.

*Widths*

- **A text is at most 46rem wide,** as before. A card of the description that stands
  alone, and a card of a note, keep to that.
- **The tables of claims and of History are as wide as what they hold,** not as the
  page.
