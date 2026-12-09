# Design part 17: the public site and the public repository

Agreed on 2026-12-08, with AP-213, with the sample of the page. AP-214 built the page and
the command that takes its pictures and figures, and AP-215 the readme and the licence;
AP-218 opened the repository and published the site on 2026-12-08. Changed on
2026-12-08 with AP-231, at the human's word: the site opens without the phone's picture,
which AP-221 adds afterwards, and is not built yet.

It says how to make what the [scope](../scope/scope.md) lists under "The public site and
the public repository": the site's one page, its pictures and figures, how it is
published, the readme and the licence, the two checks before the repository is opened,
the trial of the readme, and the opening itself.

## What you do

1. **You read two lists before the opening:** what the search of the commits found, and
   where the repository names or quotes you.
2. **You make a second user on this machine for the trial,** with the commands that the
   lead gives you, and remove it afterwards with those it gives you then.
3. **You say at the terminal that the repository is opened.** The lead then makes it
   public, publishes the site and tells you when its address answers.
4. **You take one picture on your phone, after the opening:** a question of an agent on
   Telegram with your answer under it, with AP-221. Every other picture is taken by a
   command.

## The page

The sample is [samples/public-site-look.html](samples/public-site-look.html), with its
pictures in `samples/public-site-pictures/`. The page is built from it, word for word.
The human agreed its look and its click on a picture on 2026-12-08. After that the lead
changed these sentences of it, to make them true, and the human agreed them with this
design:

- **What installing needs** now names systemd, curl and Python 3.9 or newer, and says
  that the portal sends nothing outside the machine unless Telegram is connected.
- **The step that installs Node** no longer says to skip it with nvm, and the step that
  installs the service says what happens with no systemd.
- **The line above the pictures** says they are pages of the portal and one chat on
  Telegram. On the site it names pages of the portal only, until AP-221.
- **Three figures:** "spent by its agents" in place of "spent on work items", the cost
  of fixing defects beside its time, and the rework "at least".
- **The first picture's caption** no longer counts the sessions on it.

What the sample cannot show:

- **The page's parts, in this order:** the sentence that carries the site with who the
  portal is for and the Activity page's picture; the six promises; the figures; the
  steps to install; the links.
- **Each promise has one picture,** as the table below says, the sixth from AP-221,
  after the opening.
- **A click on a picture shows it in full size,** over the page, at half its pixels in
  width, which is the size the page had when the picture was taken. A click anywhere,
  the button "Close" or the key Esc closes it. "Open the file" shows the picture's own
  file in a new tab. With no JavaScript the picture is a link to its file.
- **The page loads nothing from another site:** no font, no script and no picture. So
  it counts no visitors, as the scope says.
- **The day of the pictures and of the figures is written on the page,** under the first
  picture and under the figures. It is one day for the five pictures of pages and the
  figures, since one run of the command makes them all. The picture from the phone has
  its own day under it, which the human gives with it.

| Promise | Picture | Taken from |
| --- | --- | --- |
| A new session starts from what the last one left | The Project page | `/projects/AP` |
| Several sessions work side by side | The Activity page, also the first picture | `/projects/AP/activity` |
| What each piece of work cost, by model and effort | The Quality page | `/projects/AP/totals` |
| Every defect leads back to its cause | The page of a defect that is done | `/projects/AP/items/AP-200` |
| The agents change how they work | The page of a retrospective that is done | `/projects/AP/retrospectives/10` |
| You answer from your phone | The chat on Telegram, from AP-221, after the opening | the human's phone |

## The pictures and the figures

- **One command makes them again:** `bash tools/site-refresh.sh`. It takes the five
  pictures of the pages from the running portal, reads the figures, and writes both
  into the site's folder, with the day.
- **All or nothing.** It takes the pictures and reads the figures into a folder of its
  own first, and changes the site's folder only when it has all of them. When the
  portal does not answer, a page does not answer, the browser cannot be fetched, or
  fewer than two sessions are live for the Activity page, it says which, changes
  nothing and ends with a failure.
- **It commits nothing.** The lead gives the human the pictures that changed, by their
  Windows paths, and commits them at the human's word: the scope says the human sees
  each picture before it is public, and after the opening a push publishes them.
- **A picture is the first screen of its page,** 1,440 by 900, taken at twice the
  pixels, so its file is 2,880 by 1,800. The five of the sample are 2.2 MB together.
- **It uses the browser that `tools/page-picture.sh` uses,** Playwright's Chromium, kept
  outside the repository. That script takes a whole page at one width, so the site has
  a script of its own.
- **The picture from the phone is a file the human gives,** `site/pictures/telegram.png`.
  The command does not touch it.
- **The figures are read from two addresses of the API:** `GET /api/projects/AP/totals`
  and `GET /api/projects/AP/sessions`. The table says which figure is which field.
- **The command writes the figures between two marks in the page,** and the day beside
  them, so that the words around them stay as they were written.

| Figure on the page | Read from |
| --- | --- |
| Sessions | how many sessions `sessions` lists |
| Work items done | `itemsDone` |
| Spent by its agents | the sum of `costUsd` over `usage`, which holds the usage on no work item too |
| Agents' working time | `time.workingMs` |
| Defects found, and how many have a cause | how many `defects` lists, and how many of them have a `cause` |
| Faults caught in review | `faultsCaught` |
| Time spent fixing defects, and its cost | `time.defectWorkingMs`, and the sum of `costUsd` over the entries of `rows` whose `kind` is `defect` |
| Rework after reviews, at least, and its cost | `rework.workingMs`, and the sum of `costUsd` over `rework.usage` |

## The files

| File | What it is |
| --- | --- |
| `site/index.html` | The page, with its styles and its script inside it |
| `site/pictures/` | The five pictures of pages, `preview.png` for a shared link, and from AP-221 the phone's picture |
| `tools/site-refresh.sh` | The command that takes the pictures and writes the figures |
| `.github/workflows/site.yml` | What publishes `site/` on GitHub Pages |
| `README.md` | The readme, at the top of the repository |
| `LICENSE` | The MIT licence, at the top of the repository |

`README.md` is one more `.md` file outside `docs/`. The rule on docs in `CLAUDE.md` gains
it as an exception, in the work item that writes it.

## How the site is published

- **GitHub Pages publishes the folder `site/`,** through a workflow of GitHub Actions.
  It runs on each push to `main` that changes that folder, and when the lead starts it
  by hand with `gh workflow run site.yml`.
- **Why a workflow:** without one, GitHub Pages publishes the top of a branch or its
  folder `docs/`, and here both hold far more than the page.
- **The workflow's file is committed at the opening,** not before: a workflow pushed
  while GitHub Pages is off fails each time it runs, in a list of runs that turns
  public with the rest.
- **GitHub Pages is turned on for a workflow** with
  `gh api -X POST repos/ghostsysoutnull/agents-portal/pages -f build_type=workflow`.
- **Tried at the opening, on 2026-12-08, with AP-218:** the command turned GitHub Pages
  on, the workflow ran in under a minute, and
  `https://ghostsysoutnull.github.io/agents-portal/` answered with `site/index.html`
  as it is in the repository, its pictures with it. GitHub warns that the workflow's
  actions target Node 20, which its runners now replace with Node 24.
- **gh 2.46.0 makes a repository public with `gh repo edit --visibility public`** alone:
  it does not know `--accept-visibility-change-consequences`, which later versions ask
  for.
- **A shared link shows a title, one line and a picture:** the page's head names them,
  and the picture is `site/pictures/preview.png`, 1,200 by 630, cut from the first
  picture.

## The readme and the licence

- **The readme holds, in this order:** the sentence that carries the site; the Activity
  page's picture, which is the site's file; what the portal needs; the steps to install,
  which the site repeats word for word; the one more step for Telegram, from
  [running](../running/running.md), "Telegram"; links to the site and to `docs/`; the
  licence's name.
- **The steps are the sample's five.** The second, `bash tools/install-node.sh`, installs
  the Node that `.nvmrc` names, read beside the script whatever the folder it is run
  from, and makes it nvm's default. It fails when `.nvmrc` is missing. Since AP-215;
  before, it installed Node's long-term release. Tried on 2026-12-08 from `/tmp`: it
  found v26.14.0 installed already, and its checks passed.
- **The licence is the MIT text,** with the year 2026 and the name the commits carry as
  their author.

## The two checks before the opening

- **The search for secrets is `gitleaks git --redact --log-opts="--all" .`,** with
  gitleaks 8.30.1, installed in `~/.local/bin` on 2026-12-08 at the human's word. Tried
  on that day: 259 commits scanned, no leak found. It is run again on the day of the
  opening, and its last lines are written into this doc.
- **A secret that it finds** is made worthless where it came from, such as a new token
  from Telegram, and the doc says which and when. The commit that holds it stays: the
  human chose the history as it is, and a secret that opens nothing harms nothing. The
  repository is not opened before that.
- **Where the repository names or quotes the human** is a list the lead makes, with a
  search of the files and of the commits' messages for the human's name, email address
  and GitHub name, for this machine's paths, for the Telegram bot's name, and for the
  human's words in quotation marks in the docs. The human reads it and says for each
  kind what stays. The pictures are in it too: they show the bot's name, and what this
  build cost.

### What the two checks found on 2026-12-08 (AP-216)

The search for secrets, on 268 commits of every branch, with gitleaks 8.30.1:

```
INF 266 commits scanned.
INF scanned ~7344251 bytes (7.34 MB) in 1.12s
INF no leaks found
```

Run again on the day of the opening, 2026-12-08, with AP-218, on 287 commits of every
branch:

```
INF 285 commits scanned.
INF scanned ~7483892 bytes (7.48 MB) in 1.68s
INF no leaks found
```

Where the repository names or quotes the human, in the files at `731622d`, in the
messages of all 268 commits, and in every line any commit ever added:

| Kind | Where | Seen |
| --- | --- | --- |
| Name and email address | The author and the committer of each of the 268 commits | The full name and the email address, as git records them. Only a history rewritten would change it, which the scope rules out. |
| Name | The licence, as who holds the copyright, since AP-215; 2 samples, `activity-questions-look.html` and `rebased-commits-fold-look.html`, as who made a commit; 4 lines across the history | The full name, on lines of the feed and of a work item's commits. |
| Email address | No file and no commit's message | Only in the authors above. |
| GitHub name | The site's page, 5 times; the scope and this doc, 4 times; 7 samples, as links to commits | It is in the repository's own address, and cannot be left out. |
| This machine's paths | None, in the files or the history | The paths in tests and docs name made-up users, such as `/home/anna`. |
| The Telegram bot's name | The Activity picture, beside the switch; 5 samples, 7 times | The portal hears only the connected chat, so a stranger who writes to the bot is not heard. |
| The human's words | 3 samples hold the human's findings on the lead's work, 15 lines; 9 samples hold questions answered; the Project picture holds a handoff with "The human said"; the docs say 20 times what the human chose or said | Each is a finding, an answer or a choice about the work. None is about the human. |
| What the build cost | The Quality picture and the page's figures | $1,159.60 in all, with tokens and time, as the page's figures are agreed to show. |
| Messages of the commits | No name, email address, path or bot's name in any of them | Some say what the human chose, such as "the look the human chose on samples". |

What the human chose, on 2026-12-08:

- **The name and the email address of the commits' author stay,** with the history as
  it is.
- **The bot's name is in no picture and no doc that is public.** AP-223 takes the
  site's pictures again without it, puts the new Activity picture in the sample's
  folder too, and makes the samples name a stand-in, `@portal_bot`, as the tests do.
  The history still holds it: 8 lines of the samples, in 5 commits, and 3 pictures, the
  site's Activity picture and `preview.png` at `dee4f47` and the sample's Activity
  picture at `4905272`.
- **The human's words and the build's cost stay,** in the pictures, the samples and the
  docs.

## The trial of the readme

- **Where:** on this machine, as a second user, `portal-trial`, on port 4271, while the
  real portal goes on at 4270. The human chose this on 2026-12-08, over another machine,
  and with AP-217 over stopping the real portal.
- **What differs from the readme:** the port. Step 3 is
  `PORT=4271 bash tools/portal-service.sh install`, and steps 4 and 5 name 4271 in place
  of 4270. Since AP-217, `install` gives the real service, `agents-portal`, the port that
  `PORT` names and keeps it in its unit; before, it gave that service 4270 alone. So the
  trial runs every step of the install, the service's own folder included, on the
  trial user's real service. The setup guide names the address of the portal that
  serves it, so it names 4271.
- **The human makes the user,** with commands the lead gives when the trial starts: one
  makes it, one lets its services run with nobody logged in, and one lets the lead run
  commands as it with no password. Afterwards the human undoes all three, in the other
  order: the services are stopped first, or the user cannot be removed.
- **How a command runs as that user:** through `sudo -u portal-trial`, with
  `XDG_RUNTIME_DIR` set to that user's folder under `/run/user`. Without it the command
  finds no systemd for that user, and `install` would take the path with no systemd for
  the wrong reason.
- **Where it clones from:** a copy of the repository,
  `/tmp/agents-portal-trial-origin.git`, made from the lead's commit as it stands as
  its `main`, since the repository is private and that user has no login on GitHub.
  The copy is owned by `portal-trial`: git refuses to clone a folder that another user
  owns, as "dubious ownership", tried on 2026-12-08. It is outside that user's home
  folder, so the home stays empty for each run. The lead makes it as a bare clone in its
  own folder and unpacks it with `tar` as that user. Step 1 clones from it in place of
  GitHub. The clone runs the portal, so a fix is committed and put into the copy before
  the trial is run again.
- **Who tries:** a fresh agent that gets the readme's text and nothing else of this
  build. It runs each step as `portal-trial`, in that user's home folder. For the step
  in a repository of one's own it makes an empty one there, and follows the setup guide
  itself, in place of an agent in Claude Code.
- **Done when** that user's portal answers on port 4271 and lists the one project. The
  agent reports each step that failed, or that it had to guess at.
- **Left out of the trial:** Claude Code's own questions during the setup, and the last
  step, `/lead` in a new session. That user has no Claude Code. AP-29, the check of the
  setup guide by an agent in another repository, covers both, and waits for the
  human's own test.
- **What fails** is put right in the readme or in the scripts, and the trial is run
  again from an empty home folder.
- **Tried on 2026-12-08, with AP-217:** the human made the user with
  `sudo useradd -m -s /bin/bash portal-trial`, `sudo loginctl enable-linger portal-trial`,
  and a line in `/etc/sudoers.d/portal-trial` that lets the human's user run commands
  as `portal-trial` with no password. As that user, with `XDG_RUNTIME_DIR` set to
  `/run/user/1001`, `systemctl --user is-system-running` answered `running`, so
  `install` takes the path with systemd. That user has git, curl, Python 3.14 and the
  system's Node 22 at `/usr/bin/node`, and no nvm: the portal ran on nvm's Node 26. A clone of the copy as that user gave `main` at the lead's commit.
- **Removed afterwards** with, in this order: `sudo loginctl disable-linger portal-trial`,
  `sudo rm /etc/sudoers.d/portal-trial`, and `sudo userdel -r portal-trial`, after the
  trial's portal is stopped; the copy in `/tmp` is removed by the lead. Done so on
  2026-12-08.
- **What the trial found,** on 2026-12-08: step 2 failed inside the clone on a machine
  with no Node yet, fixed by AP-233; step 3 did not say it makes the service's folder,
  now said in the readme and on the site; the second run, from an empty home, passed
  each step.

## The opening

In this order, each at the human's word at the terminal:

1. The human has seen the site on this machine with its five pictures of pages, has
   read the two checks, and the trial has passed.
2. The lead sets the repository's description, its topics and the site's address, and
   turns its wiki off, with `gh repo edit`. The description is "A portal where AI
   agents and humans run software projects together: sessions that hand off, and the
   cost, time and defects of what the agents deliver." The topics are `claude-code`,
   `ai-agents`, `mcp` and `developer-tools`.
3. The lead makes the repository public, with `gh repo edit --visibility public`.
4. The lead turns GitHub Pages on for a workflow, commits and pushes the workflow's
   file, and starts it by hand.
5. The lead asks the site's address until it answers with the page, and tells the human.

## The page and the command in full (AP-214)

**The page, `site/index.html`:**

- **It is the sample's file,** with five changes and nothing else: each picture's path is
  `pictures/<name>.png` in place of `public-site-pictures/<name>.png`; the dashed box of
  the sixth promise is left out, and that promise's words take the whole width; the
  head gains the lines for a shared link; what the command writes is marked, as
  below; and the line above the pictures names pages of the portal only, with AP-231.
- **The phone's picture comes later,** with AP-221, the public site shows your picture of
  a question answered on Telegram: the human chose on 2026-12-08 not to give it now. That
  work item puts it where the dashed box was, as a link with the class `zoom` like the
  other five, with the day the human gives under it. The human chose on 2026-12-08, with
  AP-231, that the site opens without it: AP-218, the opening, does not wait for it.
- **The head's lines for a shared link:** `og:title` is the page's title, `og:description`
  is the first sentence of the class `for`, "A portal for developers who run Claude Code
  agents on their own projects.", `og:image` is
  `https://ghostsysoutnull.github.io/agents-portal/pictures/preview.png`, with its width
  and height, and `twitter:card` is `summary_large_image`. A shared link needs the full
  address of a picture; it answers only after the opening.
- **What the command writes is marked in the page.** Each of the figures' numbers, the
  count of defects with a cause in the words of the defects' card, the two costs in the
  words of the last two cards, and the two days of the pages' pictures and of the
  figures, each sits in an element with a `data-figure` attribute that names it. The
  command changes the text of those elements and no other byte of the page. A name that
  is missing from the page, or is there twice, fails the run as below.
- **The line above the pictures names pages of the portal only,** since AP-231: "Every
  picture below is real: pages of the portal, showing the record of the build that made
  it." AP-221 adds "and one chat on Telegram" back with the phone's picture.

**The command, `bash tools/site-refresh.sh`:**

- **It takes the portal's address from its first argument,** or `http://127.0.0.1:4270`
  without one. What it reads and writes, the figures from the two answers and the page
  with its marks, is code with tests in `npm test`, run on answers made in the test.
  The pictures need the browser and the real record, with AP-200 and retrospective 10:
  the lead runs the command by hand on the running portal.
- **The pictures:** each of the five pages of the table above, in a browser window of
  1,440 by 900 at twice the pixels, the first screen only, after the page has loaded
  and the network is quiet. The browser asks the pages for reduced motion, which they
  honour, so the Activity page's word "Live" is whole and green and its timeline does
  not move. Tried on 2026-12-08: the Activity page gave 2,880 by 1,800, with "Live"
  green.
- **No picture shows the Telegram bot's name,** at the human's word on 2026-12-08, with
  AP-223. The command reads the name from `GET /api/projects/AP/activity`, the field
  `telegram.bot`, which is there only while Telegram is connected. On each page, before
  its picture, it removes each element whose own text is `via @` and that name: the
  Activity page's Telegram line then reads "Telegram on" and its switch. Before the
  picture and again after it, it looks for the name, in any case, in the text of the
  page's `body` and in the value of each attribute of each element there. Found either
  time, the run fails and says which page, without the name. The second look is
  needed: the Activity page asks for itself every 5 seconds and puts the line back. A
  run that fails that way is run again; one that fails each time means a text of the
  record quotes the name, and the lead tells the human which page. With Telegram not
  connected there is no name, and nothing is removed or looked for. Read on
  2026-12-08: the Activity answer's `telegram` holds `connected`, `on`, `onSince` and
  `bot`, and the page writes the name only in `src/pages/telegram-line.ts`, `lastPart`,
  as `<span class="muted">via @name</span>`.
- **The sample's Activity picture** is the site's, copied by the lead after the run
  over `docs/design/samples/public-site-pictures/activity.png`, once, with AP-223. The
  command does not write that folder.
- **`preview.png`** is the top of the Activity page's picture, made 1,200 pixels wide
  and cut to 630 high. The browser draws it from the picture's file. Tried on 2026-12-08:
  it gave 1,200 by 630.
- **It fails, says which, and changes nothing,** when the portal does not answer, a page
  or an address of the API answers with anything but 200, the browser cannot be fetched
  or started, or fewer than two of the sessions that `sessions` lists have the state
  `live`. A page that answers 404 was tried: the browser reads its status. A session
  that ends between that check and the picture is not seen by the command: the lead
  looks at the Activity page's picture before giving it to the human.
- **The day** is the machine's own day when the run starts, as `YYYY-MM-DD`. The machine
  runs on Central time, so from 18:00 there it is already the next day in UTC, and the
  page has the machine's day.
- **How a figure is written:** a count with a comma for thousands, such as 1,235; money
  in whole dollars, rounded to the nearest with a half rounded up, such as $1,152;
  time in hours with one
  decimal, such as 45.5 h.
- **A defect has a cause** when its entry in `defects` has the field `cause`. A defect
  finished with the cause `unknown` has no such field: `finish` records no cause for it.
- **All or nothing:** the pictures and the new page are made in a folder of the system's
  own for temporary files. Only once the five pictures of pages, `preview.png` and every figure are there
  are they moved into `site/`, the page last. A run that stops before that leaves `site/` as it
  was, and the next run starts again from nothing. A move that fails part way, such as on
  a full disk, can leave new pictures beside the old page: the command says which files
  it moved, and the next run makes them all again. The temporary folder is removed
  whatever the outcome.
- **A page is waited for 30 seconds at most,** Playwright's own limit for loading a page.
  Past it the run fails as above. An address of the API is waited for 30 seconds too.
- **It ends by naming the pictures it wrote,** by their paths, all six each time, as a
  clock on each page changes them all; and the figures that changed, old and new. The lead gives the human the
  pictures' Windows paths.
- **It does not touch `telegram.png`,** nor the words of the page around the marks.

**Read on 2026-12-08 for this block:** `sessions` lists 64 sessions, of the states
`ended`, `live` and `dead`; the sum of `costUsd` over `usage` was $1,152.30, and over
`unassigned` $153.75, and `src/record/totals.ts`, `headlineOf`, makes `unassigned` from a
part of the same usage that `usage` sums whole; 23 of 36 defects had the field `cause`,
and 13 had none; `src/record/finish-rules.ts` records no cause for `unknown`, and
`src/record/defect-rows.ts` then leaves the field out; the pages are written by the
server; the dialog of a question opens only on a click; the Activity page's word "Live"
fills over 5 seconds, except with reduced motion, and the page asks for itself again
every 5 seconds whatever the motion, in `src/pages/page-frame.ts` and
`src/pages/self-update.ts`; corrected with AP-223.

## Where each fact was read

| Fact | Read in |
| --- | --- |
| The pages' addresses | `src/api/app.ts`, and each was opened on the running portal |
| The fields of the figures | the answer of `GET /api/projects/AP/totals` and of `sessions` on 2026-12-08 |
| `install` refuses a taken port, and what it does with no systemd | `tools/portal-service.sh` |
| The scripts need nvm, and the Node of `.nvmrc` | `tools/portal-places.sh`, `use_node` |
| What `install-node.sh` installs | `tools/install-node.sh` |
| What `page-picture.sh` takes | `tools/page-picture.sh` |
| What gitleaks finds | tried on this machine on 2026-12-08, with the command above |
| The repository is private, with its wiki and its issues on | `gh repo view` on 2026-12-08 |
| `gh repo edit` sets the description, the topics, the address, the wiki and the visibility | `gh repo edit --help`, with gh 2.46.0 on this machine |

## The work items

Five, in this order, all in epic 13, a public site and a public repository, and three
more after them.

| Work item | What you get |
| --- | --- |
| AP-214, the site's page, its pictures and the command that makes them again | You open the page from a file on this machine, as it will be public |
| AP-215, the readme and the licence | A stranger who opens the repository learns what it is and how to run it |
| AP-216, the two checks before the opening | You read what the search found and where the repository names you |
| AP-217, the trial of the readme | You know that a stranger's agent gets the portal running from the readme alone |
| AP-218, the opening, and the site published | The repository is public and the site answers at its address |
| AP-223, the bot's name out of the pictures and the samples | Your Telegram bot's name is in no picture and no doc that goes public |
| AP-231, the site opens without the phone's picture | The opening waits only for the trial |
| AP-221, the phone's picture on the site, after the opening | The sixth promise shows a real chat on Telegram |
