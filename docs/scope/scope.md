# Scope

Status: agreed on 2026-12-04. The view of what is happening now, in "Human views", was
added and agreed on 2026-12-05.
Review findings were added and agreed on 2026-12-05.
Epics and slices were added and agreed on 2026-12-05.
Commits and pushes were added and agreed on 2026-12-05.
Telegram was added and agreed on 2026-12-06.
The retrospective was added and agreed on 2026-12-06.
How a human judges the retrospectives was added and agreed on 2026-12-09, on two
samples.
The Telegram page, and questions recorded whether the switch is on or off, were added
and agreed on 2026-12-07.
A choice for each question with taps on Telegram was added on 2026-12-12, on a sample
the human agreed.
The timeline of the live sessions was added and agreed on 2026-12-07, on a sample the
human agreed.
Session names were added and agreed on 2026-12-07.
The public site and the public repository were added and agreed on 2026-12-08.
Worktrees were added and agreed on 2026-12-08.
Links between the pages, and a page of every address, were added on 2026-12-09, at the
human's word.
The speedometer of the timeline was added and agreed on 2026-12-09, on a sample the
human agreed.
When the human last spoke to a session, and how full its context is, were added and
agreed on 2026-12-09, on a sample the human agreed.
Help pages were added and agreed on 2026-12-11, at the human's word.
Messages from an agent were added and agreed on 2026-12-12, at the human's word.
What is happening now in all projects was added and agreed on 2026-12-12.

Scope orders the [vision](../vision/vision.md). It says what the first version includes,
what comes later and what stays out. It does not change the vision.

## The frame

Agreed on 2026-12-04.

- **What the first version proves:** both pillars, thinly. A project is run end to end
  with lead and handoff, work and defects traced to their cause, cost and time captured,
  and one human view.
- **Who uses it:** one human, with Claude Code agents, on their own projects. This portal
  is one of those projects.
- **How humans see it:** web pages that only show. Humans change things through agents or
  the API. Added on 2026-12-06: one switch on the Activity page is the first thing a
  human changes on a page, and Telegram is a second place to read and to answer. Added
  on 2026-12-07: the Telegram page has the same switch. Added on 2026-12-08: a click on
  an option answers an agent's question on the Activity page.
  Added on 2026-12-08: buttons on the Worktrees page make a worktree, bring one up to
  date and remove one.

## In the first version

| Area | What is in |
| --- | --- |
| Sessions | An agent takes the lead on a project and gets one briefing: the last handoff, the open work and what is claimed. It hands off with what was done, what is left and what was learned. A session that ended without a handoff is detected and reported at the next lead. |
| Work | Work items of three kinds: feature, defect and task. Each has a status and a history. |
| Epics and slices | Work items are grouped in two ways. An epic groups them by what the work is for. A slice groups them by what a human can see or do when it is done, and slices have an order. Each has a title, a description and its goals. A work item can be in one epic and in one slice. A slice is not done when its last work item is done: an agent checks on the running thing each thing the slice promised, and closes it with a note of what it saw and where the human can see it. Until then it reads "to be checked". The close does not need the human's word, so that the human is no bottleneck; this replaced, on the same day, a close that carried what the human said. An epic and a slice each show their work items, how far they are, and the cost, time, defects and review findings summed from those work items. The briefing names the slice under way and what the human will see when it is done, and lists the open work under its slice. Agents create and change both, and the pages show them. Added on 2026-12-05, after this build's own slices turned out to be layers that showed the human nothing. |
| Notes | Remarks on a work item, written by an agent or through the API, and returned with the item's detail. |
| Search | Text search over a project's items, notes and handoffs, for agents and through the API. Since AP-96, on 2026-12-06, for the human too, from a box on the Project page. |
| Link to code | Agents put the work item's id in commit messages and pull request titles. The portal records each commit and each push of a project's repository: every commit, on any branch, whoever made it, an agent or the human. Of a commit it keeps its id, of which a page shows the first seven characters, the first line of its message, its author, its time, its branch and the work items its message names. It keeps nothing of the code. The commits from before the portal recorded them are brought in once. A commit and a push each have a line in the feed of what is happening now. A work item's page shows the commits that name it, and a commit that names no work item is marked. The project's page shows how many commits are not pushed: the commits that a branch of the clone has and no branch of a remote has, each counted once, with the branch that has them, and the count for each branch when there is more than one. A session's page shows its commits when that page is built. The portal records nothing about pull requests. Added on 2026-12-05, after 13 commits sat on the machine with no page saying so; until then the portal recorded nothing about commits. |
| Claims | An agent claims a work item before working on it. Other agents see the claim. A claim ends when its session dies. |
| Defects | A defect is filed by an agent or through the API, and is linked to the work item that caused it. |
| Review findings | A fault that review or a check on a running portal catches before a work item is done is recorded on that work item: who found it and whose work it counts against. It is not a defect. Faults caught are shown against the defects that escaped. The cost and time of the rework they cause are shown where the record can tell them. A report that was checked and found not real is recorded as rejected, to show how often a finder is wrong. Added on 2026-12-05. Its design is [review findings](../design/review-findings.md), proposed on that day. Since 2026-12-06, a report that is true and belongs to later work is recorded as for later, and reaches that work as a note. Since 2026-12-06, the Quality page also shows the faults caught and the findings rejected for each work item, in the order the work items were done, with those not done at the end. |
| Cost | Model, effort and tokens for each session and each sub-agent, captured without agent effort. |
| Time | Elapsed time, agent working time and waiting, for each work item and each session. How long a defect lived before it was found. The share of time that goes to fixing defects. |
| Overhead | The portal's own share of each session's tokens. |
| Human views | Pages that show: where a project stands, what is happening in it now, each defect with its cause, and cost, time and defects for each kind of work by model and effort. The page of what is happening now updates itself. Added on 2026-12-07: that page has a timeline of the live sessions, for when several work at once. "The timeline" below has it in full. Added on 2026-12-09: the timeline says how fast the project spends now. "The speedometer" below has it in full. Added on 2026-12-09, at the human's word, after a review found no list of the pages and no way from one page to another but through the Project page: every page has a row of links to the Projects page and to the project's Activity, Quality and Worktrees pages; one page lists every page and every address the portal answers at, each with a line that says what it does; a page lists all of a project's sessions; and an address that is not found shows a page with links back. [The review of the addresses](../design/addresses-review.md) has what was found. |
| Access | An MCP server for agents. A REST API that covers everything the pages show and everything agents do. |
| Projects | Several projects in one flat list. Added on 2026-12-12: one page shows what is happening now in all of them. "What is happening now in all projects" below has it in full. |
| Setup by agents | An agent creates a project and sets up its repository. The human's only steps belong to Claude Code: approving the repository's MCP server once, and switching telemetry on once per machine. Added on 2026-12-07: one step that belongs to the terminal, once per machine, so that a tab shows a session's title: in Windows Terminal, turning off "Suppress title changes" for the profile. Every other action in the portal is open to agents too. Rare actions such as setup add no weight to an ordinary session. |
| The record | Nothing recorded is erased. Removing means archiving, and every change is itself recorded. |
| Telegram | Added on 2026-12-06. The human follows a project and answers the agents' questions on Telegram, while a switch on the Activity page is on. Added on 2026-12-07: every question an agent asks is recorded and shown on the pages, with the switch on or off, and one page for the whole portal shows the connection, each project's switch, when and why Telegram was not reached, and the questions with their answers. Added on 2026-12-12: an agent sends the human a message that needs no answer. "Telegram" below has it in full. |
| Retrospective | Added on 2026-12-06. A retrospective is a step of its own, outside the ordinary session: an agent runs the skill `/retrospective`, reads what the portal recorded about how the work went, and suggests changes to how the agents work. Any agent with the portal's tools can run it. The portal records each retrospective and each of its suggestions, with the figure the suggestion expects to move and its state: made, in effect, helped or withdrawn. The retrospective puts each review finding it reads under a kind of fault, and the portal counts the kinds, so that a page can show whether a kind came back. An ordinary session records nothing more for it. Each time a work item is finished, the portal works out whether a retrospective is due, from a short fixed list of simple signs that the design names. The briefing says when one is due, and lists the suggestions in effect that are still watched, one line each. The agent puts a suggestion into effect itself when it changes the agents' own rules and instructions, in a commit the human can read and undo. The choice of model and effort stays with the human. A new section of the Quality page shows the retrospectives, their suggestions, what was changed for each and whether its figure moved. Added on 2026-12-09, so that a human can judge whether the retrospectives work: a suggestion that was judged shows its figure as it stood when it was judged, beside the figure now while its change is still in the instructions. And the same section has one row for each retrospective, with the work items finished after it started and before the next one did: how many, their money and working time for each work item, the faults caught and the faults the human found for each work item, the defects that work caused, the retrospective's own cost, and how its suggestions stand. Both are read from what the portal records already. |
| Worktrees | Added on 2026-12-08, at the human's word. A page for each project lists the main folder of its clone and each worktree, with the session at work in it and what it holds that is not committed or not pushed. The page makes a worktree, brings one up to date and removes one, each with a button, an agent does the same through the API, and the setup guide gives every repository a script that does it from the terminal. "Worktrees" below has it in full. |
| Session names | Added on 2026-12-07, at the human's word. A session has a name beside its number, so that the human tells the live sessions apart at a glance, on a page and among the terminal's tabs. The name is two or three words that say what the session works on, such as "session names". The agent gives it when it first claims a work item, and can give a new one when its work changes. The record keeps each name. A session with no name yet is written with its number alone, as before. Wherever a page, a message on Telegram or the briefing names a session, it writes the name with the number. The agent also sets the title of its terminal's tab to the number and the name, such as "44 session names", and to "session 44" from the session's start until it has a name. For that the repository's own settings turn off the title that Claude Code writes itself, with no step of the human's. Changed on 2026-12-07, at the human's word: until then the human was to turn that setting on once for each machine. On Windows Terminal with WSL the human turns off "Suppress title changes" for the profile once, and a tab the human renamed by hand keeps the human's name. The title is checked on Windows Terminal alone. The portal does not see the tab, so it does not know whether the title shows. Claude Code's own name for a session, the one `/rename` gives, stays as it is: an agent at the terminal cannot set it. |
| Help pages | Added on 2026-12-11, at the human's word. The portal has pages that tell a human how it is used, reached from a link "Help" on every page. There are seven first: what a new project gets from the portal and what the portal asks of it, setting a project up, what each page shows, Telegram, a session from start to end, cost and time, and running the portal. "Help pages" below has it in full. |

## Telegram

Added and agreed on 2026-12-06, at the human's word.

The human keeps the work going while away from the terminal: they see on Telegram what
happens in a project, read what an agent tells them, answer what the agents ask, and
look things up. It follows the
vision's principle 11. Telegram is an extra way, never the only one. Everything an agent
asks is asked at the terminal too, and the human may never answer on Telegram.

**The switch**

- **A switch on a project's Activity page turns Telegram on and off** for that project.
  A project starts with it off.
- **Off:** the portal sends nothing to Telegram and reads nothing from it. Agents work
  as they do today, but for the one call that records each question and each message
  of theirs: "Questions" and "Messages from an agent" below.
- **The Telegram page has the same switch,** for each project: "The Telegram page"
  below.
- **On:** the four things below.
- **The human connects the portal to Telegram once,** before a switch can be turned on.
  The portal then talks to that one Telegram account, and answers no other.

**Messages for what happens**

- **The portal sends a message when** a session took the lead, handed off, was found
  dead or came back, when a work item was claimed or finished, when a defect was filed, when a slice
  was closed, and when commits were pushed.
- **Each message names its project, its session and its work item,** with the work
  item's title. A message for pushed commits has no session. A finish and a handoff carry their first line.
- **It comes from the record.** The agents do nothing for it.
- **Not sent:** notes, findings, edits, single commits, sub-agents, and changes to epics
  and slices other than a close. The Activity page has them.

**Questions**

- **An agent that asks the human a question asks it at the terminal, as today, and
  sends the same question to the portal.** While the switch is on, the portal sends it
  to Telegram, with the session and the work item that ask, and with each option as a
  button.
- **A message with several questions has buttons for each question.** Added on
  2026-12-12, on a sample the human agreed. The human taps an option for each question
  and sends them. The option the agent prefers is chosen for each at first, and the
  option Z still takes them all at once. Until then such a message had the one button
  Z, and every other answer was typed. The buttons are read from the question's text,
  so a question loses none when an agent passes the wrong options.
- **The human answers at the terminal or on Telegram.** The answer that comes first
  holds. On Telegram it is a button or a typed text.
- **Answered on Telegram:** the session that asked gets the answer and goes on, and its
  terminal shows the answer.
- **Answered at the terminal:** the message on Telegram says so, and its buttons answer
  nothing any more.
- **Not answered on Telegram:** the session waits at the terminal, as today. Nothing is
  decided for the human, and no time limit runs.
- **Several sessions can each have a question open.** An answer goes to the question it
  was given under.
- **Each question is recorded:** its text and options, its work item, when it was asked,
  the answer, when it came and where it was given. The time between the two counts as
  waiting on a human. Showing that apart stays in "Later", under "Waiting split by
  cause".
- **The pages show it:** on the Activity page, a question that waits opens from the
  timeline and from a work item under way that says it waits for the human, in full
  with its options, and a click on an option answers it. Changed on 2026-12-08, at the
  human's word: until then the page was to list the questions in a section of their
  own, and to answer none. The feed has a line for a question asked and for one answered, a work item's
  page shows its questions with their answers, and the Telegram page lists the questions
  of every project.
- **With the switch on or off.** Every question is sent to the portal, recorded and
  shown on the pages. The switch decides only whether it goes to Telegram. So the pages
  show what waits for the human in every session, and waiting on a human is measured,
  whether Telegram is used or not. Changed on 2026-12-07, at the human's word: until
  then, with the switch off, no question was sent to the portal and none was recorded,
  and a page would have shown nothing while a session waited at the terminal.
- **A question that waits when the switch is turned on is sent to Telegram then,** so
  that the human can turn it on when leaving the desk and answer from away. A question
  that waits when the switch is turned off stays open, and waits at the terminal.

**Messages from an agent**

Added on 2026-12-12, at the human's word. Until then an agent reached the human on
Telegram only with a question, which waits for an answer. The messages for what happens
come from the record, and say nothing in an agent's own words.

- **An agent sends the human a message that needs no answer,** such as "the page is
  ready to look at" or "the tests failed, I am on it". It is short, and in plain words.
- **It is for what the human should know now and no question covers.** The `/lead` skill
  says so, so that the messages stay few. What the record holds needs none: the messages
  for what happens say it.
- **The agent sends it with a tool, and the API has an address for it,** as for
  everything agents do.
- **The session does not wait.** It goes on with its work once the message is sent.
- **Each message is recorded:** its text, its session, the work item the session holds
  if it holds one, and when it was sent.
- **The pages show it:** the Activity page's feed has a line for it, and the Telegram
  page lists each project's messages.
- **With the switch on or off,** as a question is. The switch decides only whether the
  message goes to Telegram. There it names its project, its session and its work item,
  and it rings, as a question does.
- **A reply on Telegram does not reach the agent.** "Later" has it, under "New work
  given to an agent from Telegram".

**The Telegram page**

Added on 2026-12-07, at the human's word. Until then the connection was seen only with a
command, the reason Telegram was not reached was only in the portal's log, and an
answered question was shown nowhere.

- **One page for the whole portal,** because the portal has one connection, to one
  Telegram account. Each project's Activity page links to it.
- **The connection:** whether the portal is connected, to which account, and the command
  that connects or disconnects it.
- **Each project's switch,** which is turned there as on the Activity page.
- **When Telegram was last not reached, and why,** for each project.
- **Each project's questions:** those that wait first, each in full with how long it has
  waited. Then the answered ones, each with its answer, where it was given and how long
  it waited.
- **It changes one thing only:** the switch. A question is answered at the terminal or
  on Telegram, not on the page.
- **Each project's messages from an agent,** since 2026-12-12, the newest first.
- **Not on it:** the messages for what happens. The Activity page's feed has what
  happened.

**The menu**

- **The human sends the portal a command on Telegram and gets a menu of buttons.**
- **It shows,** for a project: its work items counted by status and the slice under way,
  the live sessions and what each holds, the questions that wait for an answer, the last
  handoff, and the open defects.
- **With several projects switched on, the menu asks which one first.**
- **It changes one thing only:** it can turn the switch off. The switch is turned on
  again on the Activity page or the Telegram page, because with it off the portal reads nothing from
  Telegram.

**What leaves the machine while the switch is on**

The titles of work items, the first lines of finishes and handoffs, the agents'
questions and messages and the human's answers pass through Telegram's servers. Nothing of the code
does.

**What it does not reach**

- **Claude Code's own prompts,** such as the one that asks whether a command may run.
  They do not pass through the portal, and stay at the terminal.
- **A session that stopped without asking through the portal.** It waits at the terminal
  until the human types there.
- **A session of an agent other than Claude Code.** Taking an answer to a session that
  waits is built for Claude Code only, as usage capture is.

**The order it is built in**

1. The switch, and the messages for what happens.
2. Questions and answers.
3. The menu.
4. Messages from an agent.

## The timeline

Added on 2026-12-07, at the human's word, on a sample the human agreed. With six or seven
sessions at work at once, the page of what is happening now was a table and a card for
each session, all of the present moment. Nothing showed the sessions side by side, or
which of them were busy a moment ago and which had gone quiet.

- **The page of what is happening now has a timeline as its first panel:** a lane for
  each live session, side by side, over the last minutes. The right edge is now.
- **A lane shows** the work item the session holds, a line for each of its runs, the
  main agent and each sub-agent, when each run reported, and a mark for each thing
  that happened: a claim, a finish, a finding, a defect, a commit, a note.
- **A run's line says its model and effort,** as text inside the lane, such as
  "sonnet-5-5 · medium + haiku-5-5 · low", which goes from the lane's left end to its
  right end and back. A switch on the panel hides the text and shows it again. Added
  on 2026-12-07, at the human's word, on the sample: a stripe of colour for each
  model, and text that moved with the lane, were tried and not taken.
- **It is for the recent activity:** the last 2 minutes when the page opens, and the
  last 5, 10 or 30 at a click.
- **It moves.** It updates every 5 seconds with the rest of the page, the lanes flow
  left between two updates, a run that has just reported beats, and what is new shows
  itself once.
- **It comes from the record.** The agents do nothing for it, and the portal answers it
  through the API, as it does everything a page shows. It is a part of the portal: no
  program runs beside the portal for it.
- **A session that waits for the human's answer shows it:** a "?" where it asked, a band
  from there for as long as the question waits, a mark where the answer came, and in
  the lane's head since when it waits. The human sees at a glance which sessions have
  stopped for them. Agreed on 2026-12-07, on the sample.
- **A session whose handoff has started says so:** "Handing off started" in its lane's
  head, and a mark where it started. The human sees a session ending while it ends.
  For it the `/handoff` skill tells the portal when the handoff starts. Agreed on
  2026-12-09, at the human's word, on a sample.
- **What it cannot show:** whether a run is working at this moment. A report comes after
  the work it tells of, so the last seconds of a run fill in when its report comes.
- **Not on it:** the sessions that ended, and any stretch of time before the last 30
  minutes. The pages of a session and of a work item have those.

## The speedometer

Added on 2026-12-09, at the human's word, on a sample the human agreed. The page of what
is happening now said what each live session had spent so far, as a total. Nothing said
how fast the sessions spend now: a session that spends fast was seen only by watching
its total climb. "Speedometer" is the human's word for it. The page calls it "spending".

- **The timeline says how fast the project spends now:** the estimated money a minute
  of the project's sessions together, with their sub-agents, as the panel's largest
  figure, and their output tokens a minute beside it, smaller. It counts every session
  of the project, also one that ended in those minutes and has no lane, so that the
  trace of a minute does not change when a session ends. The lanes' figures can
  therefore add up to less.
- **A row of the timeline traces it:** the money a minute over the panel's minutes,
  under the times and over the lanes, on the same scale of time as the lanes, so that
  a rise begins where the runs that caused it reported. The row says the highest value in view,
  and under the pointer the money and the output tokens a minute of that moment.
- **Each lane's head has its session's own figure:** the money a minute of that session
  with its sub-agents, such as "$1.02 a minute". The figure of a session that spent
  nothing is muted.
- **A figure counts the 60 seconds before its moment.** A report reaches the portal only
  once its request to the model has ended, so a figure of the instant would stand at
  zero and then jump. On 2026-12-09, of the 178 requests that this build made in 18
  minutes, half took less than 4 seconds and the longest took 64.
- **Money is the main figure, not all the tokens.** In the same 18 minutes, 94.8% of all tokens were read from the cache and 0.8% were output. The sum of
  all tokens would show how much the sessions hold in mind, not how much they do. Money
  weighs each kind of token by its price. It is an estimate, as everywhere: on a
  subscription it is not what the human pays.
- **It is a figure and a trace, not a dial.** A dial needs a highest value and a red
  part, and spending has no such value of its own. The trace lets the human hold the
  spending now against the minutes before.
- **It moves with the timeline:** it updates every 5 seconds with the rest of the page,
  and the trace flows left with the lanes.
- **It comes from the record.** The agents do nothing for it, and the portal answers it
  through the API, as it does everything a page shows. No program runs beside the
  portal for it.
- **What it cannot show:** what a request costs while it is under way. A long request
  shows when its report comes, which is when the request ends, and counts in the
  figures for the 60 seconds after that end.
- **Not on it:** a limit on the spending, and a warning when it is passed; the spending
  of any stretch of time before the last 30 minutes. Both are under "Later". The pages
  of a session and of a work item have what each has spent in all.

## When the human last spoke to a session, and how full its context is

Added and agreed on 2026-12-09, at the human's word, on a sample the human agreed, with
AP-254. With several sessions at work, the page of what is happening now showed each
session's last sign of life, which every report of its agent moves. Nothing said how long
a session had gone without the human, or how near its context was to full. The sample is
[samples/human-and-context-look.html](../design/samples/human-and-context-look.html).

- **Each live session says how long ago the human last spoke to it:** "you 13 min ago",
  in grey letters on a soft patch, in the head of its lane on the timeline, and "You last
  spoke 13 min ago" in its card.
- **What counts as speaking:** a prompt the human types into the session, and an answer to
  one of its questions, given at the terminal, on Telegram or on the page. A turn that the
  session starts by itself, as when a background command ends, does not count.
- **How the portal knows a prompt of the human's:** Claude Code reports each prompt, and
  reports a turn the session starts by itself in the same way, with nothing that tells
  the two apart. One more setting on the machine, the sixth, makes Claude Code send each
  prompt's text, and with it the text of each answer of the model. The portal reads how
  a prompt's text begins, keeps the time, and keeps nothing of either text. Tried on 2026-12-09 on Claude Code 2.1.341, with `claude -p` and with a
  session in a terminal, each sending its reports to a listener: with
  `OTEL_LOG_USER_PROMPTS=1` the turn after a background command's end began with
  `<task-notification>`. The end of a sub-agent, a scheduled wake-up and a message from
  another session were not tried: the design tries them.
- **Each live session says how full its context is:** a pill, "ctx 91%", beside the time
  since the human spoke, in the lane's head and in the card. The card also has the tokens
  in the context, "362,420 tokens".
- **The tokens come from the record:** they are in the main agent's last model request,
  which the portal records already. Read on 2026-12-09 from the record: session 74 stood
  at 362,420.
- **The share comes from the status line.** No report carries the size of the context
  window, and a model's name is the same for every size: read on 2026-12-09 in the
  reports the listener kept. Claude Code gives the share to the status line script of the
  machine, and one line in that script sends it to the portal. So the page shows the
  figure the terminal shows. Claude Code counts it against the point where it compacts
  the context, not against the whole window: 100% is a compaction.
- **The line in the status line script is the one thing that watches a session from
  outside.** "No hooks" in [capture](../design/capture.md) is narrowed for it, at the
  human's word.
- **Neither costs a token.** Claude Code sends the reports and runs the status line
  script itself, and the model sees neither.
- **Both are set once for a machine, not for each project.** The setup guide gains the
  setting and the line, beside the five settings it adds today.
- **Without them the page shows what it has:** the tokens with no share, and the time
  since the human spoke only from the session's start to its next prompt, which the
  portal cannot tell from a turn of the session's own.
- **The figures at the right of a lane's head stand in columns:** the time since the
  human spoke, the context, and for how long the work item is held. A session that holds
  nothing keeps its two in line with the others. The session's own figure of
  "The speedometer" above stands in the same row: the design says where.
- **The page of what is happening now is wider:** about 1,380 pixels in place of 1,150,
  for every panel, so that a lane's head holds the work item's title and the figures.
  A narrower window shows it as before.
- **Not in it:** the sessions that ended, the context of a sub-agent, a warning when a
  context is nearly full, and a message on Telegram for any of it. Waiting on a human as
  a total stays in "Later", under "Waiting split by cause".

## The public site and the public repository

Added and agreed on 2026-12-08, with AP-208. It orders "The portal shown to the
world" in the [vision](../vision/vision.md): what is done before the repository is
opened, what the site's first version holds, what comes later and what stays out. The
human chose the licence, the pictures and what happens to the history on 2026-12-08.

**Before the repository is opened**

- **A readme at the top of the repository.** It opens with the sentence that carries
  the site, from the vision, and shows one picture of a real page. It says what the
  portal needs to run, gives the steps to run it and the line that puts a repository on
  it, and links to the site and to the docs.
- **The MIT licence,** as a file at the top of the repository, in the human's name.
  Chosen by the human over Apache 2.0 and AGPL.
- **The history stays as it is.** The commits made so far are public with the rest, and
  each names its author: the human's name and email address. Chosen by the human over a
  repository that starts from one new commit, and over a history rewritten with another
  address. With either of those, the links from the portal's pages to this build's
  commits on GitHub would lead nowhere.
- **Every commit is searched for tokens, keys and passwords,** and what the search found
  is written down. A secret that is found is made worthless where it came from, such as
  a new token from Telegram, before the repository is opened.
- **The human reads what the repository says about them.** The docs and the messages of
  the commits quote the human's words to the agents. The lead lists where, and the human
  says what stays.
- **The steps of the readme are tried by an agent that knows nothing of this build,**
  until the portal runs and one repository is on it. The trial runs where no portal
  is: on another machine, or as another user of this one. Beside the real portal it
  would put the real service on the trial's code. What fails is put right in the readme
  or in the scripts, and the trial is run again.
- **The site is made and the human has seen it,** on this machine, with every picture
  on it but the one from the phone, which comes after the opening: the human chose so
  on 2026-12-08.
- **The repository's page on GitHub says what it is:** a description of one line, its
  topics and the site's address. Its wiki is turned off. Its issues stay on, so that a
  stranger can report a fault, and nothing is promised about an answer.
- **The repository is opened at the human's word at the terminal,** when everything
  above is done. It is hard to undo: what was public once may be kept by others.
- **The site is published right after,** and the opening is done when its address
  answers. Whether GitHub publishes a site from a private repository depends on the
  account, so the site is not counted on before.

**The site**

- **One page,** at the address GitHub Pages gives the repository,
  `https://ghostsysoutnull.github.io/agents-portal/`. It is in English.
- **It opens with the sentence that carries the site,** who the portal is for, and a
  picture of a real page, all on the first screen.
- **Then the six things the vision promises,** each with a picture of where it is kept:
  a real page of the portal for five of them, and a real chat on Telegram for the
  answer from the phone, added after the opening.
- **Then the proof:** this build's own figures on a day the site names. They are its
  sessions, its work items done, its defects with their causes and the faults caught in
  review, and, from the day the portal counted them, what the work cost and how long it
  took, with what of both went to fixing defects and to rework after a review.
- **Then how to install it:** what the portal needs, the steps, and the line to say to
  an agent. They are the readme's steps, word for word.
- **It ends with links** to the repository and to its docs.
- **The pictures are of this build's own record,** each with the day it was taken.
  Chosen by the human over a copy of the pages that a visitor clicks through. The human
  sees each picture before it is public, since the pages and the chat hold the human's
  words.
- **One command takes the pictures of the pages again,** so that the site follows the
  portal when a page changes.
- **The site is part of the repository.** Its text and its pictures are files there.
- **It reads well on a phone and on a wide screen.**
- **A link to the site shows a title, one line and a picture** where it is shared, such
  as in a chat or in a post.

**What installing takes, and the site says so**

- **A machine with Linux, or Windows with WSL,** with systemd, git, nvm with Node 26,
  Python 3.9 or newer and Claude Code. The portal is tried on nothing else.
- **The steps of today:** clone the repository with git, install what it depends on,
  install the service, then say one line to an agent in a repository of one's own. No
  installer and no package.
- **One more step for the answer from the phone:** a bot of one's own on Telegram, and
  one command that connects the portal to it. The portal runs without it.

**Not on the site**

- No sign-up, no form and no counting of visitors.
- No page, figure or quote that is made up.
- No promise of support, or of dates.

## Worktrees

Added and agreed on 2026-12-08, at the human's word, with AP-220.

Several sessions build at the same time only when each has a folder of its own. In one
folder, the half-built work of one breaks the tests of the other. Git gives such a
folder as a worktree: one more folder of a clone, as a rule on a branch of its own. It
follows the vision's problem "Agents working at the same time collide".

The human chose on 2026-12-08: a page of its own shows a project's worktrees, the page
makes one, brings one up to date and removes one, for which the portal runs git on the
machine, and the setup guide gives every repository the script. Making a worktree goes
the whole way: the fetch, and the project's own steps. "Added to that choice" below
lists what this section adds, each with its reason.

In this section, a project's main branch is the branch of its remote that its sessions
build on: `main` of `origin` in this build. Another project may have another.

**How it is today**

- **This build makes its worktrees with a script of its own,** `tools/worktree.sh`. The
  setup guide gives a repository no such script.
- **No page shows a worktree.** On 2026-12-08 this build's clone had seven beside its
  main folder. Four of them were 38 commits behind the main branch, and two held
  changes that were not committed.
- **The portal does not know which folder a session works in,** and not where a
  project's clone is on the machine.
- **The portal runs no command on the machine:** no git, and no other program.

**The Worktrees page**

- **One page for each project.**
- **It lists the main folder of the project's clone and each worktree of that clone.**
  For each of them it shows:
  - its folder and its branch;
  - the live session that works in it, with the work item that session holds, or that
    no live session is known to work in it;
  - how many commits it is behind the main branch;
  - how many of its commits are not pushed;
  - whether it holds changes that are not committed;
  - when a session last worked in it.
- **The page fetches nothing.** How far behind a worktree is, is counted against the
  main branch as the clone last fetched it, and the page says when that was.
- **A worktree that can be removed with no work lost is marked.** It has a branch, no
  live session is known to work in it, and it holds no change that is not committed and
  no commit that is not pushed. The main folder is never marked.
- **A worktree with no branch is listed and says so,** such as the folder that this
  portal's service runs from, or a worktree in the middle of a rebase. The page neither
  marks it nor removes it.
- **A project whose clone the portal does not know has no list,** and the page says
  what makes the clone known.
- **What it cannot show:** a session that did not say which folder it works in. Those
  are the sessions from before, a session that never took the lead on the portal, and
  an agent that leaves its folder out. The page shows no session for them.

**Making and removing a worktree**

- **A button on the page makes a worktree.** The human types a name for it. The portal
  fetches from the remote, then makes the folder beside the main folder, named after
  the main folder and that name, on a new branch of that name that starts at the main
  branch. This build's `agents-portal-ui`, on the branch `ui`, is one.
- **The new worktree is ready for a session.** It gets the approval of the portal's MCP
  server, which Claude Code keeps in a file that git does not carry. When the project
  names steps of its own for a worktree, such as installing what it depends on, the
  portal runs them too.
- **The page then shows the command that starts a session there.** The portal starts no
  session.
- **A button brings a worktree up to date.** The portal fetches from the remote, then
  writes the worktree's commits that are not pushed anew on the main branch, and runs
  the project's own steps again. It is refused, with the reason on the page, while a
  live session is known to work in the worktree, and while the worktree holds a change
  that is not committed, a new file included.
- **A conflict undoes it.** When the worktree's commits do not fit on the main branch,
  the portal leaves the worktree as it was, and the page says so. The conflict is
  settled at the terminal.
- **A button removes a worktree and its branch.** It is refused, with the reason on the
  page, while a live session is known to work in the worktree, and while the worktree
  holds a change that is not committed, a new file included, or a commit that is not
  pushed.
- **What goes with the folder:** the files in it that git ignores, such as what was
  installed there, or a file of settings. Git removes them without asking. The page
  says so before it removes.
- **A session that did not say its folder is not seen,** so its worktree can be brought
  up to date or removed under it when it holds nothing that is not committed. A change
  that is not committed still refuses both, whoever made it.
- **The main folder and a worktree with no branch are neither brought up to date nor
  removed** from the page.
- **The portal runs git for this,** in the project's clone, on the machine the portal
  runs on: to read what the page shows, and to make a worktree, bring one up to date
  and remove one. Git runs the clone's own hooks then, as it does at the terminal, the
  portal's own repository script among them. It also runs the project's own steps for
  a worktree.
- **Of the project's files, the portal touches only those in the worktree it makes,
  brings up to date or removes.** It makes no commit of its own and pushes nothing.
- **It reaches outside the machine only when a worktree is made or brought up to
  date:** for the fetch, and for the project's own steps when they do. It does so at
  the word of the human or of an agent, with Telegram's switch on or off.

**What is recorded**

- **Each worktree that is made, brought up to date or removed,** with its name, its
  branch, and who asked for it: the human on the page, or a session. Each has a line in
  the feed of what is happening now. A refusal is not recorded.
- **The folder a session works in.** The session says it when it takes the lead, and
  makes no call more for it. The sessions from before said none.
- **Not recorded:** how far behind a worktree is, and what it holds that is not
  committed. They are read from git for the page. The portal keeps nothing of the code.

**For agents**

- **An agent makes a worktree, brings one up to date and removes one through the API,**
  with the same refusals. No ordinary session needs to.

**The script for every repository**

- **The setup guide gives a repository a script** that makes a worktree, removes one,
  and brings one up to date with the main branch, from the terminal.
- **It refuses to remove a worktree that holds a change that is not committed or a
  commit that is not pushed,** as the page does. Whether it also asks the portal for a
  live session is for the design.
- **Bringing up to date does what the page's button does,** but for a conflict: the
  script stops at it, and leaves it to whoever ran it, as this build's script does
  today.
- **This build uses it too,** in place of `tools/worktree.sh`.

**Added to that choice**

The human's choice did not name these. Each is here for the reason given.

- **What the page shows of a worktree beyond its folder and its branch:** they tell a
  worktree in use from one left behind.
- **The folder a session says when it takes the lead:** without it no page can say who
  works where, and no removal can be refused for a session at work.
- **A line in the feed for each worktree made, brought up to date or removed:** every
  change made through the portal is recorded and shown.
- **The API for agents:** the vision's principle 9.
- **A conflict undoes the page's bringing up to date:** nobody is at a terminal in that
  worktree to settle it.
- **The script brings a worktree up to date too:** this build's script does today.

**Where it holds**

- **The portal and the clone are on one machine,** as in the first version.
- **One clone for each project,** as for commits and pushes.

**Not in it**

- **Starting a session.** The human starts Claude Code in the folder, at the terminal.
- **Commits, pushes and conflicts.** The portal makes no commit of its own, pushes
  nothing and settles no conflict.
- **Removing work.** The portal removes no worktree that holds a change that is not
  committed or a commit that is not pushed, at anyone's word.
- **Telegram.** No message says that a worktree was made or removed, and the menu lists
  none.
- **Which session builds what.** The human says it, as today.
- **The rules that a project's sessions follow when several work at once,** such as how
  their commits meet. A project's own instructions have them.

**The order it is built in**

1. The Worktrees page, with what it shows.
2. The script, through the setup guide.
3. Making, bringing up to date and removing, on the page and through the API.

## Help pages

Added and agreed on 2026-12-11, at the human's word, with AP-287. The human asked what the
portal would impose on a new project that has its own agents and its own way of working,
and wants only to see its agents' activity. The answer was in the setup guide, which is
written for an agent, in the skills' text and in the code, and on no page a human reads.

- **The portal has help pages, for a human.** A link "Help" on every page leads to them.
- **They are the same for every project.** A help page says what the portal does and what
  it asks of any project. What this build asks of its own agents, such as its tests, its
  sub-agents and its slices, is this build's own and is on no help page.
- **A help page is short and says one thing.** It is written for a human with no file of
  the repository open, and it names the page or the command the human needs next.
- **What a help page says of the portal is checked against the portal,** not against a
  doc: what a skill asks of an agent is told apart from what the portal refuses.
- **The setup guide stays as it is,** for an agent. The help page on setting a project up
  is for the human beside that agent.

**The seven pages first**

| Page | What the human reads there |
| --- | --- |
| A new project on the portal | What the project gets, the least it needs for its sessions to show, what the skills ask of its agents, what the portal refuses, and what the project may cut. |
| Setting a project up | What to tell the agent, which files the agent writes in the repository, and the steps that stay with the human: approving the tools, telemetry, the status line and the tab's title. |
| The pages | One short part for each page of the portal: what it shows and which question it answers. |
| Telegram | Connecting it, the switch on the Activity page, and answering an agent's question from the phone. |
| A session from start to end | `/lead`, claiming and finishing a work item, `/handoff`, and what a dead session is. |
| Cost and time | Where the figures come from, and what time and cost on no work item mean. |
| Running the portal | Starting, stopping and updating it, and where its logs and its record are. |

**The order it is built in**

1. The link "Help" and the first page, "A new project on the portal".
2. The other six pages.

## What is happening now in all projects

Added and agreed on 2026-12-12, at the human's word, with AP-297. With sessions at
work in two projects at once, Agents Portal and Island City, the human kept two pages of
what is happening now open, one for each project. Nothing showed the sessions of all
projects side by side, or which of them, in any project, had stopped for the human.

- **One page shows what is happening now in every project.** It is for watching: every
  live session of every project on one screen, and which of them wait for the human. It
  is not for reading back what happened.
- **First, who waits for the human:** each question of a live session, of any project,
  that waits for its answer, with its project, its session and since when it waits. With
  none it says so.
- **Then one timeline:** a lane for each live session, the lanes grouped under each
  project's name, all on one scale of time. A lane shows what it shows on its project's
  page: the work item the session holds, its runs, the marks of what happened, a
  question that waits, how long ago the human spoke to it, and how full its context is.
- **It says how fast all projects spend now:** one figure for all projects together,
  with its trace over the timeline's minutes, and one figure for each project beside its
  name. Each lane keeps its session's own figure.
- **Then the work under way:** each work item that a session holds, with its project,
  its session and for how long.
- **Last, one short feed:** the last things that happened in any project, newest first,
  each line with its project.
- **A project with no live session** has one line under its name that says so, and no
  lane. An archived project is not on the page.
- **It updates every 5 seconds,** as a project's page of what is happening now does, and
  the timeline moves as it does there.
- **It is a page of no project.** Every page's row of links has it, after "All
  projects".
- **It comes from the record.** The agents do nothing for it, and the portal answers it
  through the API, as it does everything a page shows.
- **Not on it:** each run with its tokens and its money, the sessions found dead, the
  work items finished today, and the Telegram switch. A project's own page of what is
  happening now has them, one click from the project's name. Groups of projects, and
  the figures of several projects added up over a stretch of time, stay under "Later".

## Later

| What | Why it waits |
| --- | --- |
| Epics inside epics, and slices inside epics | An epic holds no epic, and a slice belongs to no epic. Two flat groupings are enough to read one project. |
| Links from items to pull requests | The item id in a pull request's title is enough to start with. The portal does not create pull requests; agents use their own tools. Commits were in this row until 2026-12-05. |
| The files a commit changed, and the lines it added and removed | The first line of its message says what it is for. |
| Commits on a slice's page | Each of the slice's work items shows its own. |
| Groups of projects, their nesting and roll-up | One human with a few projects can read them one by one. Since 2026-12-12 one page shows what is happening now in all projects; groups, and figures of several projects added up over a stretch of time, stay here. |
| A timeline of a past stretch of time, or of sessions that ended | Added on 2026-12-07. The timeline shows the live sessions and the last 30 minutes at most. A session's own page tells what it did. Since 2026-12-09 this holds for the timeline's spending too. |
| A limit on the spending, and a warning when it is passed | Added on 2026-12-09. The timeline shows how fast the project spends, and the human judges it. What is too fast is not known yet: the first figures are of one evening. |
| Waiting split by cause | The first version shows waiting as one total. Showing waiting on a human apart comes next. |
| Several humans, accounts and permissions | The first version has one human. |
| Pages where humans create and edit work | The first version's pages only show. |
| Muninn as a name or logo | The project is named Agents Portal. Muninn, one of Odin's two ravens, whose name means "memory", is kept for later use, perhaps as the logo. Noted on 2026-12-04. |
| Agents other than Claude Code | Claude Code is the first. The API is open to others from the start, but usage capture is built for Claude Code only. |
| New work given to an agent from Telegram | Added on 2026-12-06. The human answers and reads there first. An instruction that no agent asked for is a larger thing. Since 2026-12-12 a reply to an agent's message is part of it. |
| Answering Claude Code's own prompts from Telegram | Added on 2026-12-06. They do not pass through the portal. |
| Choosing which messages Telegram gets | Added on 2026-12-06. One fixed list first. |
| Typing an answer on a page, or answering on a page other than the Activity page | Added on 2026-12-07. Narrowed on 2026-12-08: the Activity page answers with a click on an option. |
| A way other than Telegram to reach the human | Added on 2026-12-06. The questions and their answers are recorded on the portal, whatever carries them, so another way can be added. |
| A copy of this build's pages that a visitor clicks through | Added on 2026-12-08. Pictures of the real pages show the portal first. A copy is much more work, and each of its pages must be read by the human before it is public. |
| An installer or a package, and machines other than Linux and WSL | Added on 2026-12-08. The site gives the steps of today. The service is built on systemd, and nothing else is tried. |
| A domain of its own for the site | Added on 2026-12-08. The address GitHub Pages gives is enough to start with. |
| A film of the portal at work | Added on 2026-12-08. The pictures come first. |
| How strangers take part: a guide for changes, and what happens to their reports and pull requests | Added on 2026-12-08. The repository is opened to be read and installed first. |
| Telling the world about the site, such as in a post | Added on 2026-12-08. The human does that when the site is there. |
| Starting a session in a worktree from a page | Added on 2026-12-08. The page shows the command, and the human runs it at the terminal. |
| Worktrees of a clone on another machine than the portal's | Added on 2026-12-08. The first version has one human, with the portal and the clones on one machine. |
| The rules for several sessions at once, for every project | Added on 2026-12-08. This build's own are in its build guidelines. Another project writes its own. |
| Lessons about one piece of code | Added on 2026-12-06. Such as a file that caused two defects, handed to the agent that changes it next. The portal keeps nothing of the code. |
| Choosing or tuning what makes a retrospective due | Added on 2026-12-06. One fixed list first. |
| A retrospective over several projects | Added on 2026-12-06. Each project's record is read by itself first. |
| Help pages on the public site | Added on 2026-12-11. They are on the portal first. |
| A search over the help pages | Added on 2026-12-11. Seven short pages are read from a list. |

## Out

These follow from the vision's "What it is not" and are not planned at all.

- Humans approving each piece of work.
- The portal picking the model and effort.
- Forecasts and dates.
- A ranking of models or agents.
- A public service for unrelated organizations.
- Recording what an agent catches and fixes inside its own session.