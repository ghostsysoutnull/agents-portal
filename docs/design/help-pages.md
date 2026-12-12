# Help pages

Design part 22. Agreed on 2026-12-11, with AP-287, on a sample the human agreed:
[a help page](samples/help-page-look.html). AP-288 built the link "Help", the addresses,
the page and the first help page. The other six help pages are not built yet: "The work
items" below has the three that add them.

The sample has the look. The first help page's text is
[its doc](../help/new-project.md), which differs from the sample's in three places that
the check of the rules found untrue. What the sample cannot show is here: the link, the addresses, where the text is kept, what each
of the seven pages holds, and how a help page is kept true.

## Why

The human asked what the portal would impose on a new project that has its own agents and
its own way of working, and wants only to see its agents' activity. The answer was in the
setup guide, which is written for an agent, in the skills' text and in the code. No page
said it to a human. [The scope](../scope/scope.md), "Help pages", has what was agreed:
seven pages, the same for every project, each short and about one thing.

## The link "Help"

- **"Help" is in the row of links of every page,** between "Pages and API" and
  "About ↗". The three stand together at the row's right end: the row's free space now
  comes before "Pages and API", the last link but two. It leads to `/help`, with nothing
  after a `?`, also on a page of a project.
- **A help page is a page of no project.** Its row has "All projects", "Pages and API",
  "Help" and "About ↗". "Pages and API" leads to `/api` there.
- **"Help" is marked on every help page,** and is no link there, as
  [the pages](pages.md), "The row of links (AP-242)", has it for the other pages. On every
  other page it is a link and is not marked.
- **Read in the code on 2026-12-11:** `pagesRow` in `src/pages/pages-row.ts` makes the row
  for every page, and `rowOnlyHead` for a page with no head. The style
  `nav.pages > :nth-last-child(2) { margin-left:auto; }` puts "Pages and API" at the right
  end today.

## The addresses

| Address | What it answers |
| --- | --- |
| `GET /help` | A redirect, with the status 302, to the first help page of the list, `/help/new-project`. |
| `GET /help/{page}` | The help page of that name. |
| `GET /api/help` | `{ pages }`: the help pages in their order, each with its `name` and its `title`. |
| `GET /api/help/{page}` | `{ page, pages }`: `page` has the `name`, the `title` and the `text` of that help page, and `pages` is the list of `GET /api/help`. |

- **The list of the help pages is in the code, in one place:** each page's name and its
  title, in their order. It holds the help pages that are written. With AP-288 it holds
  one, `new-project`, "A new project on the portal". The other six come with their work
  items: `setting-up`, `pages`, `telegram`, `session`, `cost-and-time` and `running`.
- **A name is looked up in the list, and only a name of the list leads to a file.** What
  the caller wrote in the address is never made into a path. A name that is none, such as
  `..%2Fsetup%2Fsetup-guide` or one of a page not written yet, is refused by the API as
  an address that is not there. The page `/help/{page}` reads the API first, and on that
  refusal shows the page for an address that is not there, for its own address, as
  [the pages](pages.md), "The page for an address that is not there (AP-244)", has it.
- **The page reads `GET /api/help/{page}`,** and shows nothing that it does not answer.
- **The page of pages and API gains them:** two rows among the pages, "Help" with `/help`,
  which is a link, and "Help page" with `/help/{page}`, which is text, as every address
  with a part other than the project is there. And the two addresses of the API in a
  group "Help", the last group.
- **None of the four needs a project,** and each answers on a portal with none.
- **An answer reads no event of the record.** `GET /api/help` reads no file, and
  `GET /api/help/{page}` reads one.

## Where the text is kept

- **One doc for each help page, in `docs/help/`,** named by the page's name, such as
  `docs/help/new-project.md`. A human reads the same text on GitHub.
- **The portal reads the doc at each call,** from its own folder, as it does the setup
  guide: `SetupGuide` in `src/api/setup-guide.ts`. So a help page is always the one of
  the code that runs. The service's folder holds `docs/`, as the setup guide shows.
- **`{portal}` and `{folder}` in a help doc are filled in** with the portal's address and
  its folder, as in the setup guide and in one pass, so that a command on a help page can
  be copied as it stands. Any other word in braces stays as written.
- **A doc that cannot be read** is refused by `GET /api/help/{page}` as `GET /setup`
  refuses an unread guide: `{ refusal }` with the status of a fault, and a line that names
  the file and the system's reason, such as `ENOENT`. Its page then has a head that holds
  the row of links alone, with "Help" marked, and that line under it, with the same
  status. It has no list: the refusal is all the page read. The other help pages stay.
- **The doc's first line is `# ` and the page's title,** the same as in the list: a test
  holds the two equal. The page takes the title from the list and leaves that line out
  of the text.

**The shape of a help doc.** The `text` of the answer is the doc as it is written, filled
in. The page turns it into HTML by these rules alone, and no library does it.

| In the doc | On the page |
| --- | --- |
| The first line, `# ` and the title | Left out: the title is in the page's head. |
| A line of three backticks, and all up to the next such line | A block of code, with its lines kept as they are, blank ones too. It is found first, before the doc is cut at its blank lines. |
| A line that starts with `## ` | A block of its own, whatever stands before and after it: a panel starts, with the rest of the line as its heading. Each block after it is in that panel, up to the next such line. |
| Other lines that stand together, with a blank line, a line of `## `, a block of code or an end of the doc at each side | A block. |
| The first block, when it is a paragraph | The lead: larger letters, above the panels. |
| A block whose lines all start with a bar | A table. The first line has the headings, the second, of bars, dashes and spaces, is left out, and each other line is a row. A cell is what stands between two bars, with no space at its edges. A cell holds no bar. |
| A block whose first line starts with `- ` | A list. Each line that starts with `- ` starts an entry, and a line that starts with two spaces goes on with the entry before it. |
| Any other block | A paragraph. Its lines are joined by a space, as are the lines of one entry of a list. |
| A paragraph that stands right after a table, in the same panel | A remark on the table: a paragraph in small, muted letters, as the sample has it under its first two tables. |
| Words between two backticks | Code. Nothing inside it is read as a link or a mark. |
| `[words](address)` | A link, when the address is the file of a help page of the list, such as `setting-up.md`, which leads to `/help/setting-up`, or starts with `https://` or `http://`. With any other address, the words alone and no link. |
| `[asked]` and `[refused]` | A mark: "asked" in grey, "refused" in amber. Any other word in brackets stays as written. |

- **Code, links and marks are read in a paragraph, a cell of a table, an entry of a list
  and a panel's heading,** and not in a block of code.
- **Every character of the doc is shown as text.** A `<` or an `&` in a help doc is
  shown as it is, and no HTML of the doc reaches the page.
- **A block before the first `## ` that is not the lead** is shown above the panels, as
  the block it is.
- **A help doc has no heading below `## `,** no bold or slanted words and no picture: the
  page would show their signs as written.

## The page

The sample has it. In words:

- **The head** has the row of links, the page's title, and beside it "Help · page 1 of 7",
  with the page's own number and how many the list holds: "page 1 of 1" with AP-288.
- **It has no "As of".** A help page shows nothing of the record, so the moment it was
  loaded says nothing. The page for an address that is not there has none either.
- **At the left, the list of the help pages,** under "Help", in their order. The page
  that is open is marked and is no link. The list stays in view as the text scrolls.
- **At the right, the text:** the lead, then one panel for each `## ` of the doc. A
  panel's heading stands at its left, since a help page is read from top to bottom.
- **Under the last panel, "Next:" and a link to the next help page.** The last help page
  has none.
- **In a narrow window** the list stands above the text.
- **A help page names another page of the portal by its name,** such as "the Activity
  page", with no link: that page is a project's, and a help page has no project.

## What each page holds

Each row is a panel. The first page is written out in the sample.

**1. A new project on the portal** (`new-project`)

| Panel | What it says |
| --- | --- |
| The lead | The portal brings a project three skills and four small scripts, and no rule on how the project is built. |
| The least a project needs | `/lead` at a session's start, `/handoff` at its end, and nothing more: what each gives, and what is so without it. |
| What the setup writes in the repository | Each file and what it is for, and what the setup does not write. |
| What the skills ask of the project's agents | Each thing, whether a skill asks it or the portal refuses a call that breaks it, and what is so without it. |
| Cutting what a skill asks | The skills are files of the repository, and a second setup writes the portal's over them. |

**2. Setting a project up** (`setting-up`)

| Panel | What it says |
| --- | --- |
| The lead | One line to the agent sets a repository up, and a few steps stay with the human. |
| What you say to the agent | The line of the readme, with this portal's address, and what the agent asks back: the project's key and its name. |
| What the agent does | It checks first and writes nothing on a clash. It asks before each write. It commits nothing. |
| What stays with you | A new session and `/lead`, approving the portal's tools, and once for the machine: telemetry, the status line and the tab's title. |
| Setting up again | It keeps what is the project's own, brings the portal's files up to date, and names each skill that differed. |

**3. The pages** (`pages`)

| Panel | What it says |
| --- | --- |
| The lead | Each page answers one question, and the row of links leads to each. |
| Pages of every project | The Projects page, the page of pages and API, and Help. |
| Pages of one project | Project, Activity, Quality, Worktrees and Sessions: for each, what it shows and the question it answers. |
| Pages of one thing | Item, Slice, Epic, Session and Retrospective: for each, what it shows and how it is reached. |

**4. Telegram** (`telegram`)

| Panel | What it says |
| --- | --- |
| The lead | The portal tells the human what happens and carries the agents' questions, on a bot of the human's own. |
| Connecting | Making the bot, and the one command that connects it. |
| The switch | The button on a project's Activity page, and that a new project starts with it off. |
| What reaches you | The messages for what happens, in a list. |
| Answering a question | A tap on an option or a reply, and how the answer reaches the session that asked. |

**5. A session from start to end** (`session`)

| Panel | What it says |
| --- | --- |
| The lead | A session runs from `/lead` to `/handoff`, and the portal records what it held between them. |
| `/lead` | The briefing: the last handoff, what other sessions hold, the open work. |
| A work item | Claiming one, one at a time, finishing it with a closing note, and a defect with its cause. |
| A question | Written at the terminal, copied to the portal, answered at either place. |
| `/handoff` | What was done, left and learned, and what the next session reads of it. |
| A dead session | 30 minutes of silence with no handoff: what the pages show, and how it comes back. |

**6. Cost and time** (`cost-and-time`)

| Panel | What it says |
| --- | --- |
| The lead | Claude Code reports each request to the model, and the portal adds the reports up. No agent counts anything. |
| Where the figures come from | Telemetry, set once for the machine, and which reports count: those between a session's lead and its handoff. |
| Cost | An estimate, by model and effort, for each session, sub-agent and work item. |
| Time | Elapsed time, working time and waiting, and how each is counted. |
| On no work item | What a session did while it held none. |
| No data | A stretch with no report reads "no data", not zero. |

**7. Running the portal** (`running`)

| Panel | What it says |
| --- | --- |
| The lead | The portal runs as a service of the human's user, from a folder beside the clone. |
| Start, stop and restart | The commands. |
| Updating it | The command that brings the service to the pushed code. |
| Its logs and its record | Where each is, and that nothing recorded is erased. |
| A second portal | Running one beside the first, to try things out. |

## How a help page is kept true

- **Each thing a help page says of the portal is read from the code or seen on a running
  portal** when the page is written, not taken from a design doc.
- **Tests hold what a test can hold:**
  - Every name in the list has a doc whose first line is its title in the list, and
    whose first block after it is a paragraph.
  - The help page "The pages" names every page that `GET /api/addresses` lists, from
    AP-289 on.
  - Every address that a help doc writes after `{portal}` is one the app answers.
- **A work item that changes what a help page says changes the help doc in the same
  commit.** The build guidelines gain that line with the first work item below.

## What changes in the other docs when it is built

- **[The pages](pages.md):** "The row of links (AP-242)" gains "Help", and the table of
  what is marked gains a row for a help page. "Rules for every page" names the help page
  beside the Activity page as an exception to "As of loading". "The page of pages and API (AP-243)" gains the two rows and
  the group.
- **[API and MCP](api-and-mcp.md):** the two addresses of the API.
- **`CLAUDE.md`:** a row for each doc of `docs/help/`, as it is added.
- **The readme:** "More" gains a line to the help pages.

## The work items

| Work item | What it gives |
| --- | --- |
| AP-288 | The link "Help", the four addresses, the page, and the first help page, "A new project on the portal". |
| AP-289 | The help pages "Setting a project up" and "The pages". |
| AP-290 | The help pages "Telegram" and "A session from start to end". |
| AP-291 | The help pages "Cost and time" and "Running the portal". |

## Left out

- **Help pages on the public site,** and a search over them: the scope's "Later" has
  both.
- **Help for an agent.** The setup guide and the skills stay what an agent reads.
- **New pictures for the public site.** Its pictures of pages show the row of links
  without "Help" until the site is next refreshed.
- **A link from a page to the help about it,** such as from the Activity page to "Cost
  and time". The row's one link comes first.
