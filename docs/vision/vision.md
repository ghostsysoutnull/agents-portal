# Vision

Status: agreed on 2026-12-04. Epics and slices, in "How projects are organized", were
added and agreed on 2026-12-05. Reaching the human away from the terminal was added
and agreed on 2026-12-06. The retrospective was added and agreed on 2026-12-06: one
line in "The problem", one sentence in the Quality pillar, principle 12, one line in
"What success looks like" and one in "What it is not". "The portal shown to the
world", the last section, was added and agreed on 2026-12-08.

## What it is

A portal where AI agents and humans run software projects together. Agents use it to pick
up work, record what they did and pass it on to the next session. Humans use it to set
direction, to see what is happening, and to see the quality, cost and time of what the
agents deliver.

## Who it is for

Small teams where several humans and several agents share projects. One portal serves
one team.

## How projects are organized

Projects live in groups. A group holds projects and other groups, to any depth, like
folders. Cost, time and defects roll up at every level, so a human can read them for one
project, for a group or for everything.

Inside a project, work items are grouped in two ways. An epic groups them by what the
work is for. A slice groups them by what a human can see or do when it is done, and it is
not done until an agent has checked that on the running thing. The human's word is not
needed for it. A work item can be in one epic and in one slice. Added on 2026-12-05: a
project built in pieces that show nothing leaves the human unable to watch or to step in.

## The problem

- **Agents lose context between sessions.** Each new session spends time and tokens
  finding out what the previous one already knew.
- **Agents working at the same time collide.** Two sessions pick the same work, or one
  undoes what the other did.
- **Humans cannot see what agents did.** Finding out where a project stands means reading
  session transcripts.
- **Nobody knows what quality the agents deliver, at what cost, or in how much time.** A
  defect is fixed and forgotten. Nothing connects it to the agent, model and effort that
  produced the work, so nobody can tell whether a cheaper model is good enough or a
  stronger one is worth it. Nobody can tell where the time went either: to the agent
  working, or to work waiting.
- **Work stops when the human leaves the terminal.** An agent that needs an answer waits
  until the human sits down again. From anywhere else the human cannot see that it
  waits, or what it asks. Added on 2026-12-06.
- **Agents repeat faults that were already caught.** What a review caught, what a defect
  was traced to and what the work cost are all recorded, and no agent reads them. Each
  session starts with the habits of the one before. Added on 2026-12-06.

## The two pillars

- **Continuity** is how agents work. A session starts by taking the lead on the work and
  ends by handing it off.
- **Quality** is what humans watch. Every piece of work records which agent, model and
  effort produced it, what it cost and how long it took. Every defect points back to the
  work that caused it. Agents read the same record in a retrospective, and change how
  they work from it. Added on 2026-12-06.

## Principles

1. **Continuity between sessions.** Taking the lead and handing off are the centre of an
   agent's use of the portal. Tracking and dashboards support them.
2. **Every defect is tracked and traced to its cause.** A defect is anything wrong that is
   found after the work was handed off as done, whoever finds it: a human, another agent
   or a test. It counts against the work that caused it, never against whoever found or
   filed it. What an agent catches and fixes inside its own session is not a defect.
3. **Agent efficiency comes first, with one exception.** Usage data (model, effort,
   tokens) and time are captured without the agent doing anything. Agents are not asked
   to record more for the sake of a dashboard. The exception is quality: agents record
   what is needed to trace a defect to its cause.
4. **The portal is cheap to use.** An agent's normal session needs only a handful of
   portal calls. The portal measures its own overhead, as a share of each session's
   tokens, and shows it to humans.
5. **Time is shown in two forms.** Elapsed time runs from when work is opened to when it
   is done. Agent working time is the part an agent spent on it. The gap between them is
   waiting, and waiting on a human is shown apart from other waiting. This covers
   features, defect fixes and sessions alike.
6. **Time also measures quality.** The portal shows how long a defect lived before it was
   found, and what share of all time goes to fixing defects instead of building.
7. **Performance data informs a human choice.** It shows cost, time and defects side by
   side, for each kind of work, so that humans can choose the right model and effort. It
   is evidence to read, not a ranking and not a target, because harder work goes to
   stronger models and raw numbers would mislead.
8. **Humans direct, agents do the work.** Humans set direction and priorities, watch, and
   step in when needed. They do not approve each piece of work.
9. **Agents can do everything except erase the record.** Anything that can be done in the
   portal can be done by an agent, including setting up a new project and starting its
   first session with no human involved. Rare actions such as setup add no weight to an
   ordinary session. Nothing recorded is erased: removing means archiving, and every
   change is itself recorded, because the quality pillar depends on a record that can be
   trusted.
10. **Any agent can take part.** The portal serves any agent that can use MCP or REST.
    Claude Code is the first.
11. **A human away from the terminal can follow the work and answer the agents.**
    Added on 2026-12-06. The portal sends the human what happens in a project and
    what the agents ask, to where the human is, and takes the human's answer back to the
    agent that asked. The human switches this on and off. While it is off, the portal
    sends nothing outside the machine and listens to nothing from outside it. It is an
    extra way, never the only one: a question is always asked at the terminal too, the
    answer that comes first holds, and no agent depends on an answer from away. Each
    question and its answer are recorded, so that waiting on a human is measured and not
    guessed.
12. **The record steers the agents' next work, through a retrospective.** Added on
    2026-12-06. A retrospective is a step of its own, outside the ordinary session. In
    it an agent reads what the portal recorded about how the work went: the faults
    caught, the reports found not real, the defects and their causes, the cost and the
    time. It suggests changes to how the agents work. The portal works out its figures
    each time a work item is finished, and says when a retrospective is due. Each
    suggestion names the figure it expects to move. The next retrospective reads whether
    it moved, and withdraws what did not help. The agent puts a suggestion into effect
    itself when it changes the agents' own rules and instructions, in a change that a
    human can read and undo. The choice of model and effort stays with humans, as
    principle 7 says. What a retrospective concluded reaches the next agent where it
    reads anyway: in its instructions, and in what the portal hands it when it starts
    work. An ordinary session makes no call more for it and records nothing more.

## What success looks like

- An agent starting a session knows what was done last, what is open and what others are
  working on, without finding it out again.
- Two agents on the same project do not do the same work.
- A human can tell where a project stands, and what the agents did, without reading a
  transcript.
- For any defect, a human can see which work caused it and which agent, model and effort
  produced that work.
- A human can see, for each kind of work, what each model and effort level costs, how
  long it takes and how many defects it lets through.
- A human can see where the time went: agents working, work waiting on a human, or work
  waiting on something else.
- A human can read all of this for one project, for a group of projects, or for
  everything.
- The portal's own share of a session's tokens stays small, and a human can see it.
- A human away from the terminal sees what the agents do and what they ask, and an
  answer given there lets the agent that asked go on. Added on 2026-12-06.
- A human can see what a retrospective suggested, what was changed for it, and whether
  the kind of fault it was about came back. Added on 2026-12-06.

## What it is not

- Not a gate where humans sign off on every step.
- Not tied to one agent or one vendor.
- Not a public service for many unrelated organizations. Groups organize one team's
  projects. They are not walls between customers.
- Not a leaderboard of models or agents.
- Not a system that picks the model and effort by itself. That choice stays with humans.
- Not a forecasting tool. It shows where time went and promises no dates.
- Not a tracker that agents update step by step. Heavy bookkeeping is a design failure.
- Not a chat that the work depends on. The human may never answer from away, and then
  everything goes as it does at the terminal alone. Added on 2026-12-06.
- Not a system that changes how agents work out of sight. Every change a retrospective
  makes can be read and undone by a human, and it ranks no agent. Added on 2026-12-06.

## The portal shown to the world

Status: agreed on 2026-12-08, with AP-206.

The repository becomes public, and a site on GitHub Pages says what the portal is. The
human decided both on 2026-12-08. This section says who the site is for and what it
sells. What the site holds is for the scope, and how it looks for the design.

### Who the site is for

A developer who runs Claude Code agents on their own projects, and would install the
portal. They have met the problems above in their own work. They read fast, they trust
what they can see and try, and they leave a page that only makes claims.

The portal is for small teams, and its first version is used by one human with their
agents, as the scope says. The site speaks to that developer, who installs it.

### What it sells

One sentence carries the site: **your agents go on where the last session stopped, and
you see what they did, what it cost and what went wrong.**

Under it, each thing the site promises is one of the problems above, turned round and
said in the visitor's words:

- A new session starts from what the last one left, and not from nothing.
- Several sessions work side by side and never take the same work.
- You see what each piece of work cost and how long it took, by model and effort.
- Every defect leads back to the work that caused it.
- The agents read that record themselves, and change how they work.
- You follow the work and answer your agents from your phone.

### The proof is this build's own record

From its second day on, 2026-12-05, the portal was built by agents that worked on it,
and it recorded them: their sessions and work items, the defects and their causes, and,
from the day the portal counted them, what the work cost and how long it took. No claim
on the site is worth as much as that record.

- **The site shows the portal's own pages of that record,** as they stood on a day that
  the site names. No page is drawn for the site, and no figure is made up. The human
  chose this on 2026-12-08, over an example project made for the site.
- **The site says of the portal only what its pushed code does.** When the portal
  changes, the site changes with it.
- **The record shows what went wrong too:** the defects, the faults caught in review
  and what they cost. A record that hides nothing is trusted more than one that shows
  only what went well.

### What a visitor does

1. **Understands it in a minute:** what the portal is, and whether it is for them.
2. **Sees it at work,** on the real pages.
3. **Installs it:** from the site to a portal that runs on their own machine, with one
   repository of their own on it, with nobody to ask. Principle 9 already says that an
   agent sets up a repository by itself. The site hands the visitor the line to say to
   their agent.

### What the public repository needs

- **A stranger who opens it learns what it is and how to run it,** before reading any
  code.
- **A licence says what they may do with it.** Which licence is the human's choice.
- **Nothing is public that the human did not choose to show,** in the repository and on
  the site. Every commit made before the repository is opened is public with the rest.
  The record that the site shows holds the human's own words: questions answered,
  corrections and handoffs. Both are checked for secrets, and for what they say about
  the human, before they are public.

### What success looks like

- A developer who has never heard of the portal can say, after one minute on the site,
  what it does and whether it is for them.
- From the site, that developer has the portal running with a repository of their own
  on it, without asking anyone.
- Everything the site says of the portal is true of its pushed code.

### What it is not

- Not a hosted service. Nobody signs up, and each team runs its own portal, as "Who it
  is for" above says.
- Not a show of made-up data.
- Not a promise of support, or of dates.
