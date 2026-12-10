# Design part 20: when the human last spoke to a session, and how full its context is

Status: agreed on 2026-12-09, with AP-259. Built so far, on 2026-12-09: the prompts and
`humanSpokeAt`, with AP-262; the context's tokens, the address and `context`, with
AP-263; the page, with AP-264. AP-265 builds the setup: the guide's sixth setting and
status line lines.

It follows the [scope](../scope/scope.md), "When the human last spoke to a session, and
how full its context is". The look is in the sample the human agreed,
[samples/human-and-context-look.html](samples/human-and-context-look.html): its
spacing, sizes and colours are not repeated here.

## What it gives

On the Activity page, each live session says two things more, in the head of its lane on
the timeline and in its card:

- **"you 13 min ago":** how long ago the human last spoke to the session.
- **"ctx 91%":** how full its context is, and in the card the tokens in it.

The page is also wider.

## What was tried

All on 2026-12-09, on this machine, with Claude Code 2.1.341. A trial session sent its
reports to a listener on a port of its own, which kept each report's attributes without
the human's name. No trial touched the real record.

| What | How | What was seen |
| --- | --- | --- |
| A turn after a background command's end, in print mode | `claude -p` with a prompt that runs `sleep 6; echo done` in the background | A second `user_prompt` report, with the same attributes as the first. |
| The same in a terminal | `claude` in a `tmux` window, the prompt typed with `tmux send-keys` | The same. Nothing tells the two reports apart: not `prompt_length`, not `delivery.mode`, which neither has, and not `prompt`, which is `<REDACTED>` in both. |
| The same with `OTEL_LOG_USER_PROMPTS=1` | both ways above | The typed prompt's `prompt` is the text typed. The second one's begins with `<task-notification>`. |
| The end of a sub-agent started in the background, with the setting | `claude` in a `tmux` window, the prompt asks for one `general-purpose` sub-agent | Two more `user_prompt` reports: the first begins with `<agent-message from="`, the second with `<task-notification>`. |
| What else the setting sends | the same trial | Each `assistant_response` report carries the model's answer as `response`, in clear. |
| What the status line script gets | the same trial, with a status line script that kept its input | `session_id`, and `context_window` with `used_percentage`, `context_window_size` and `total_input_tokens`. Before the first model request `used_percentage` is `null`. It ran 6 times in 22 seconds. |
| What the share is counted against | the same trial | 39,652 tokens in a window of 1,000,000 read `used_percentage` 10. Claude Code counts it against the point where it compacts the context, not against the whole window. |
| The tokens of the context in the reports | the same trial, and the real record read with `sqlite3`, read only | A main agent's model request has `input_tokens`, `cache_read_tokens` and `cache_creation_tokens`, and their sum, 39,652, is the status line's `total_input_tokens` of that moment. Session 74 stood at 362,420. |
| A model request for a prompt suggestion | the same trial | Claude Code makes one after a turn, with `query_source` `prompt_suggestion` and no sub-agent: its sum was 40,784 where the turn's last request had 40,236, and the status line's `total_input_tokens` stayed at 40,236. |

**Not tried:** a scheduled wake-up, a message from another session, a prompt the human
sends while a turn runs, a compaction, which may send a prompt's report of its own, and
the status line while a sub-agent runs in the foreground.
"What it cannot tell" below says what each may do to a figure.

## The prompts

**The sixth setting.** `OTEL_LOG_USER_PROMPTS` set to `1`, in the human's own Claude
Code settings, beside the five of [capture](capture.md), "Telemetry". With it Claude
Code sends the text of each prompt, and of each answer of the model, in its reports.
They go to the portal's address on the same machine. The portal reads how a prompt's
text begins and keeps none of it: not in the record and not in a log.

**The report.** The portal takes one more kind of report:

| Report | `event.name` | What the portal takes |
| --- | --- | --- |
| Prompt | `user_prompt` | `prompt`, of which it reads only how it begins. |

As every report, it carries `session.id` and `event.timestamp`. A prompt's report with
no `prompt` is dropped, as any report that lacks something the portal takes.

**Whose prompt it is** is read from `prompt`, as it comes, with nothing trimmed:

| `prompt` | It is | What the portal does |
| --- | --- | --- |
| is `<REDACTED>` | not known: the setting is off | records it as not known |
| begins with `<task-notification>` or with `<agent-message ` | a turn the session starts by itself | drops it |
| anything else, the empty text included | the human's | records it as the human's |

- **What is recorded** is the event `prompt-reported`: when it was made, and `from`,
  `human` or `unknown`. Nothing of the text, and not its length.
- **Which session it belongs to** is settled as for every report: the session opened
  last with the report's Claude Code session id. With none, it is dropped. So the prompt
  that typed `/lead` is dropped: it comes before its session.
- **It is a sign of life,** as every report the portal takes: a prompt recorded for a
  session found dead brings it back. A dropped one is not.
- **It belongs to no work item,** and nothing of cost or time is counted from it.
- **The log's line for a batch** counts a recorded prompt among the recorded. A
  session's own prompt is dropped while the batch is read and is counted in no line, as
  every report of a kind the portal does not take.

**What it cannot tell**

- **A prompt that begins with one of the two openings** reads as the session's own. A
  human does not type them.
- **A turn that starts in another way,** such as a scheduled wake-up or a message from
  another session, reads as the human's unless its text begins with one of the two
  openings. Neither was tried. This build uses neither.
- **A prompt the human sends while a turn runs** is expected to be reported as any
  other. Not tried.

## When the human last spoke

A session's `humanSpokeAt` is the latest of these moments:

- **its start,** the time of its `session-started`: a session starts at the human's
  word, and the prompt that started it is dropped, as above;
- **each prompt recorded as the human's,** at the time it was made, which is Claude
  Code's clock;
- **each answer to one of its questions,** at the time of its `question-answered`, which
  is the portal's clock, wherever it was given: at the terminal, on Telegram or on the
  page.

Both clocks are the machine's own. Nothing is rounded in the record.

**It is not known** while the session's last recorded prompt is one of `unknown`. The
last is the one made last, and of two made at one moment the one recorded later. The
setting is off then, so a later prompt of the human's cannot be told from a turn of the
session's own. The session then has no `humanSpokeAt`. An answer to a question does not
bring it back: only a prompt recorded as the human's does.

- **A session with the setting off** has a `humanSpokeAt` from its start until its
  first prompt's report, which a sub-agent's end sends too.
- **A session that ended or was found dead** keeps what it had. No page shows it: the
  figure is for live sessions.

## The context

**The tokens** are read from the record, with nothing new recorded: the
`model-request-reported` of the session's main agent that was made last, by its
`madeAt`, and of it the input tokens plus the cache read tokens plus the cache creation
tokens.

- **A session with no model request of its main agent** has no tokens.
- **After a compaction** the next request is small, and the figure falls with it.
- **A request for a prompt suggestion counts as any other** of the main agent: the
  portal does not keep what tells it apart. In the trial it stood 548 tokens above
  the turn's last request, and the next turn's request puts it right.

**The share** comes from the status line script of the machine, which Claude Code runs
with the session's state on its input.

- **The script sends** the session's `session_id` and `context_window.used_percentage`
  to the portal, each time it runs and the share is not `null`. It sends in the
  background and does not wait for the answer, so that the status line is not held up.
  "Setting up" below has the lines.
- **It is the figure the terminal shows** when the human's status line shows
  `used_percentage`, as this machine's does. Claude Code counts it against the point
  where it compacts the context, so 100% is a compaction, not a full window.
- **"No hooks" is narrowed for it:** [capture](capture.md) says that nothing watches a
  session from outside. The status line script is the one thing that does, at the
  human's word on 2026-12-09.

**The address** is `POST /api/context`, with a body of two keys:

```json
{ "claudeCodeSessionId": "7a9bd8ef-af26-40d6-8c17-d37dd1f6e6d2", "usedPercentage": 91 }
```

- **The same door as REST:** the host check and JSON only.
- **`usedPercentage`** is a number of 0 or more. The portal rounds it to a whole
  number, half up. Nothing was found that says Claude Code stops at 100, so a higher one
  is taken as it is. Anything else, a missing key, and a `claudeCodeSessionId` that is not
  a text of at least one character are refused with 400, as a body that is not valid.
- **Which session it belongs to:** the session opened last with that Claude Code
  session id, when it is live. With none, or when that session ended or was found dead,
  nothing is recorded. The script runs for every Claude Code session on the machine,
  also those that never took the lead on a portal.
- **It is answered with `{}` and 200** whether something was recorded or not, so that
  the script needs no case of its own.
- **It is recorded only when it changes:** the event `context-reported`, with the
  share, when the session has none recorded or its last one differs. A share that
  repeats the last one records nothing. So a session records at most one event for each
  step of 1%, however often its script runs.
- **It is not a sign of life,** and brings no dead session back: the status line also
  runs when the human changes a mode in a session that does nothing. Today every event
  of a session is a sign of life but `tool-call-measured`. `context-reported` is the
  second that is not, and [records](records.md) says so with the build.
- **It is not logged** when it records nothing, since the script runs every few
  seconds. Today the door logs every answered `POST` under `/api`: this address tells
  the door when it recorded nothing, and the door then writes no line. A recorded one
  has the line of any write, and a refused one the line of any refusal.
- **Two at once:** two runs of the script for one session may reach the portal in
  either order. The later one recorded stands, and the next run puts it right.

## What the addresses answer

- **`activity`:** each entry of `sessions` gains two keys of its own, beside `session`
  and `heldSince`:
  - **`humanSpokeAt`,** when it is known;
  - **`context`,** with `tokens` when the session has them and `share` when one is
    recorded, a whole number of percent. A session with neither has no `context`.
- **`timeline`:** each lane gains the same two keys, with the same values, beside its
  `session`.
- **Nothing else changes.** `session` itself gains nothing, so the Project page, a
  session's own page and the `sessions` addresses, which read the same sessions, answer
  as before.
- **The cost:** neither key adds a read of the whole record for each session. The
  developer measures both answers on a copy of the real record before and after, and
  the work item's note has the figures.

## What the page shows

**The lane's head** has, at its right, in this order and in columns that line up from
lane to lane: the time since the human spoke, the context, for how long the work item
is held, and the session's figure of [the speedometer](speedometer.md). A question that
waits stands before the time, at the left of the columns.

- **The time** reads "you 13 min ago", with the length written as the page writes every
  length. Under the pointer: "You last typed to this session, or answered a question of
  it, at 19:59:31."
- **A session with no `humanSpokeAt`** has an empty place there, so that the columns
  hold.
- **The context** is a pill, "ctx 91%". With tokens and no share it reads the tokens in
  thousands, "ctx 362k", and under 1,000 tokens the tokens as they are. With no
  `context` the place is empty.
- **Under the pointer of the pill:** "362,420 tokens in its context. The share is
  Claude Code's, of what the context holds before it is compacted." With no share:
  "362,420 tokens in its context. No share was sent: the status line script of this
  machine does not send it." With a share and no tokens, the second sentence alone.
- **A question that waits** keeps its words, "? waits for your answer, for 43 s". Today
  it stands before "held for", and alone at the right for a session that holds nothing.
  Since AP-264 it stands before the time, at the left of the columns. It has no column
  of its own, and the three columns keep their places with it and without it, which they
  could not with the question between the context and "held for", as this design had it
  first.

**The session's card** gains two figures after "Last sign of life":

- **"You last spoke"** with "13 min ago", and "no data", muted, with no `humanSpokeAt`.
- **"Context"** with the pill and "362,420 tokens". With no share, the tokens alone.
  With no tokens, the pill alone. With no `context`, "no data", muted.

**Both are as of the page's last update,** every 5 seconds, as the page's other times
are. Nothing counts on between two updates.

**The page is wide already,** since AP-272: its `main` has the class `wide`, 86rem, as
every other page of a project has.

**Rules for every page** in [the pages](pages.md) hold: the page reads only the
answers of `activity` and `timeline`, and writes every number and length as they say.

## Setting up

**The setup guide** gains both, in its step for telemetry, once for the machine:

- **The six settings:** `OTEL_LOG_USER_PROMPTS` joins the five. A machine with the five
  and not the sixth is the case "some are missing": the guide shows the missing one,
  says that it makes Claude Code send the text of the prompts and of the model's
  answers to the portal, which keeps none of it, and asks whether it may add it.
- **The status line:** the agent reads `statusLine` in the human's own settings.
  - **No status line:** it asks whether it may write a small script,
    `~/.claude/agents-portal-status-line.py`, which sends the share and prints the
    model's name and the share, and name it in the settings.
  - **A status line whose command runs one script that the agent can read:** it shows
    the lines below, fitted to the script's language, and asks whether it may add them.
  - **Anything else,** such as a command that is no file, or a script that sends the
    share already: it says what it found and changes nothing.
- **A repository whose own settings name a status line** shows that one in its
  sessions, in place of the human's. The guide reads the human's own settings only, and
  says so when the repository it sets up names one.
- **On a no** it adds nothing, and the setup is done all the same.

**The lines,** in Python, for a script that has its input as `data`:

```python
# Agents Portal: send the share of the context used when it changes.
import json, os, subprocess
used = (data.get("context_window") or {}).get("used_percentage")
if used is not None and data.get("session_id"):
    sent = os.path.expanduser("~/.cache/agents-portal/context-" + data["session_id"])
    last = open(sent).read() if os.path.exists(sent) else None
    if last != str(used):
        os.makedirs(os.path.dirname(sent), exist_ok=True)
        open(sent, "w").write(str(used))
        body = json.dumps({"claudeCodeSessionId": data["session_id"], "usedPercentage": used})
        subprocess.Popen(
            ["curl", "-s", "-m", "2", "-o", "/dev/null", "-H", "content-type: application/json",
             "-d", body, "{portal}/api/context"],
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
```

- **`{portal}`** is the portal's address, which the guide fills in as it does elsewhere.
- **It sends only a share that differs** from the one sent last for that session, kept
  in a small file under `~/.cache/agents-portal/`: a call costs the portal about 35 ms,
  and the status line runs every few seconds.
- **A portal that does not answer** costs the script nothing: `curl` gives up after 2
  seconds, in a process of its own, and says nothing.
- **A machine with no `curl`:** the guide's step says so and adds nothing.

## What the build changes in the other docs

Each work item changes the docs that state what it changes: [capture](capture.md), for
the sixth setting, the report and "No hooks"; [records](records.md), for the two events;
[the API](api-and-mcp.md), for the address; [the timeline](timeline.md) and
[the pages](pages.md), for the answers and the page;
[the setup guide's design](setup-guide.md), [the guide itself](../setup/setup-guide.md)
and [running](../running/running.md), for the settings and the status line.

## The build

Four work items, in this order. Each is named here with what the human gets from it.

| Work item | What the human gets |
| --- | --- |
| AP-262, the portal knows when the human last spoke to each session | Nothing to see yet: the portal takes the prompts' reports, records them, and `activity` and `timeline` answer `humanSpokeAt`. |
| AP-263, the portal knows how full each session's context is | Nothing to see yet: the address for the status line, the event, and `context` in both answers. |
| AP-264, the Activity page shows both figures, and is wider | "you 13 min ago" and "ctx 91%" in each lane's head and each card, as on the sample. |
| AP-265, the setup guide adds the sixth setting and the status line's lines, and this machine gets both | The figures fill in on this machine, and a new machine gets them from the guide. |
