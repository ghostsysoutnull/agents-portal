#!/usr/bin/env python3
"""A sample of the Activity page with a timeline of the live sessions.

It is a sample to look at, not a part of the portal. It shows the running
portal's own Activity page with one panel added above "Work": a lane for each
live session, moving with each 5-second update. Every other address is passed
on to the portal, so the links work. It changes nothing: only GET is answered.

The portal's activity answer says how each run stands now, not how busy it was
before. So the sample asks the portal every 5 seconds and keeps what changed
between two asks. How busy a run was is known only from when the sample
started to watch; the bars of the runs and the marks of what happened reach
further back, as far as the answer does.

    python3 tools/activity-timeline-sample.py
    then open http://127.0.0.1:4290/projects/AP/activity
"""

import argparse
import html
import json
import re
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

STEP_S = 5
WINDOWS_MIN = (2, 5, 10, 30)
DEFAULT_WINDOW_MIN = 2
# A run "reports" while its last report is no older than three updates.
REPORTING_S = 3 * STEP_S
# What came since the last update is new, and flashes once.
NEW_S = STEP_S + 1
KEPT_S = 40 * 60
WORK_PANEL = '<section class="panel"><h2>Work'

RUN_COLOURS = {
    "main": "violet",
    "developer": "blue",
    "reviewer": "amber",
    "tester": "green",
}
KIND_COLOURS = {"feature": "blue", "defect": "red", "task": "violet"}

# What happened, as the feed marks it: the sign on the timeline, the feed's
# word and the feed's colour.
EVENT_MARKS = {
    "item-claimed": ("▶", "claimed", "amber"),
    "item-finished": ("✓", "done", "green"),
    "finding-recorded": ("◆", "finding", "red"),
    "finding-rejected": ("◇", "finding rejected", "red"),
    "finding-withdrawn": ("◇", "finding withdrawn", "red"),
    "defect-filed": ("▲", "defect", "red"),
    "cause-recorded": ("▲", "cause of a defect", "red"),
    "commit-recorded": ("●", "commit", "violet"),
    "note-added": ("✎", "note", "grey"),
    "session-took-lead": ("○", "took the lead", "grey"),
    "session-came-back": ("○", "came back", "grey"),
}
OTHER_EVENT = ("·", "change", "grey")
# A sub-agent's start and end are the ends of its bar.
NOT_MARKED = {"sub-agent-started", "sub-agent-finished"}

# A run's model and effort are one line of text under its bar, which goes from
# the lane's left end to its right end and back, this many seconds each way.
SWAY_S = 14

STYLE = """<style>
.tl-top { display:flex; justify-content:space-between; align-items:baseline; gap:1rem; flex-wrap:wrap;
  font-size:.85rem; margin:.2em 0 .5em; }
.tl-windows a, .tl-windows strong { display:inline-block; padding:.05em .6em; border:1px solid var(--line);
  margin-left:-1px; }
.tl-windows strong { background:#1b3f63; color:var(--fg); }
.tl-switch { margin-left:1.6em; }
.tl-windows :first-child { border-radius:.6em 0 0 .6em; margin-left:.4em; }
.tl-windows :last-child { border-radius:0 .6em .6em 0; }
.tl-row { display:grid; grid-template-columns:8.5rem minmax(0,1fr) 6.5rem; column-gap:.7rem; align-items:center; }
.tl-label { text-align:right; white-space:nowrap; font-size:.8rem; }
.tl-last { font-size:.8rem; white-space:nowrap; font-variant-numeric:tabular-nums; }
.tl-plot { position:relative; height:18px; overflow:hidden; }
.tl-plot::after { content:""; position:absolute; top:0; bottom:0; right:0; width:2px; background:var(--fg);
  animation:tl-now 5s ease-out forwards; }
@keyframes tl-now { from { box-shadow:0 0 10px 2px #fff; opacity:1; } to { box-shadow:0 0 0 0 #fff; opacity:.55; } }
.tl-row.tl-axis .tl-plot::after { display:none; }
.tl-row.tl-events .tl-plot { height:20px; }
.tl-row.tl-axis .tl-plot { height:18px; }
.tl-drift { position:absolute; inset:0; animation:tl-drift 5s linear forwards; }
@keyframes tl-drift { to { transform:translateX(calc(-1 * var(--tl-step))); } }
.tl-flow { position:absolute; top:4px; bottom:4px; opacity:.55;
  background-image:linear-gradient(90deg, transparent 0 35%, currentColor 100%); background-size:25px 100%;
  -webkit-mask-image:linear-gradient(90deg, transparent, #000 85%); mask-image:linear-gradient(90deg, transparent, #000 85%);
  animation:tl-flow 1s linear infinite; }
@keyframes tl-flow { to { background-position-x:25px; } }
.tl-head { position:absolute; right:5px; top:50%; width:8px; height:8px; margin-top:-4px; border-radius:50%;
  border:1px solid currentColor; opacity:.45; }
.tl-head.tl-reporting { background:currentColor; opacity:1; animation:tl-beat 1.25s ease-out infinite; }
@keyframes tl-beat { from { box-shadow:0 0 0 0 currentColor; } to { box-shadow:0 0 0 9px transparent; } }
.tl-pulse { display:inline-block; width:.6em; height:.6em; border-radius:50%; border:1px solid var(--muted);
  align-self:center; flex:none; margin:0 .3em 0 .3em; }
.tl-pulse.tl-reporting { border-color:#7ee787; background:#7ee787; color:#7ee787; animation:tl-beat 1.25s ease-out infinite; }
.tl-cell.tl-new { animation:tl-flash 2.5s ease-out; transform-origin:center; }
@keyframes tl-flash { from { transform:scaleY(1.5); filter:brightness(2.2); box-shadow:0 0 12px 3px currentColor; }
  to { transform:scaleY(1); filter:none; box-shadow:none; } }
.tl-ev.tl-new { animation:tl-pop 2.5s ease-out; }
@keyframes tl-pop { from { transform:translateX(-50%) scale(3); filter:brightness(2); } 35% { transform:translateX(-50%) scale(1); }
  to { transform:translateX(-50%) scale(1); filter:none; } }
.tl-tick { position:absolute; top:0; bottom:0; width:1px; background:var(--line); opacity:.35; }
.tl-time { position:absolute; top:0; transform:translateX(-50%); white-space:nowrap; font:.72rem/18px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
  color:var(--muted); }
.tl-bar { position:absolute; top:4px; bottom:4px; border-radius:3px; background:currentColor; opacity:.2; }
.tl-cell { position:absolute; top:1px; bottom:1px; background:currentColor; border-radius:1px; }
.tl-model { position:absolute; top:0; left:0; z-index:1; white-space:nowrap; cursor:default; color:var(--fg);
  font:.72rem/18px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; letter-spacing:.02em;
  text-shadow:0 0 2px #0f1216, 0 0 3px #0f1216, 0 0 5px #0f1216, 0 0 7px #0f1216;
  animation:tl-sway var(--tl-sway) ease-in-out infinite alternate; }
.tl-model .tl-also { opacity:.7; }
.tl-model.tl-over { animation:none; opacity:.7; left:4px; }
@keyframes tl-sway { from { left:4px; transform:translateX(0); } to { left:calc(100% - 20px); transform:translateX(-100%); } }
.tl-unknown { position:absolute; top:0; bottom:0; opacity:.5;
  background:repeating-linear-gradient(135deg, transparent 0 4px, var(--line) 4px 5px); }
.tl-ev { position:absolute; top:1px; transform:translateX(-50%); font-size:.85rem; line-height:18px; cursor:default;
  text-shadow:0 0 3px #0f1216, 0 0 3px #0f1216; }
.tl-wait { position:absolute; top:2px; bottom:2px; border-radius:3px; background:#ffc857; opacity:.22; }
.tl-wait.tl-open { opacity:.4; background:repeating-linear-gradient(90deg, #ffc857 0 6px, #ffc85799 6px 12px);
  background-size:24px 100%; animation:tl-flow 1.2s linear infinite reverse; }
.tl-ev.tl-q { font-weight:700; color:#ffc857; }
.tl-waits { color:#ffc857; font-weight:600; }
.tl-ev.tl-up { top:-4px; }
.tl-ev.tl-down { top:6px; }
.tl-lane { border-top:1px solid #2a323d; padding:.45rem 0 .5rem; }
.tl-lane.tl-quiet .tl-who strong { color:var(--muted); }
.tl-who { display:flex; gap:.5em; align-items:baseline; margin-bottom:.15rem; white-space:nowrap; overflow:hidden; }
.tl-who .tl-title { overflow:hidden; text-overflow:ellipsis; }
.tl-who .tl-held { margin-left:auto; padding-left:1em; font-size:.8rem; }
.tl-who .tl-waits { margin-left:auto; padding-left:1em; font-size:.8rem; }
.tl-who .tl-waits + .tl-held { margin-left:0; padding-left:1.2em; }
.tl-legend { border-top:1px solid #2a323d; padding-top:.55rem; font-size:.8rem; display:flex; gap:.3em 1.3em; flex-wrap:wrap; }
.tl-legend .tl-swatch { display:inline-block; width:1.6em; height:.75em; vertical-align:baseline; position:relative;
  margin-right:.35em; }
.tl-legend .tl-swatch i { position:absolute; inset:0; }
@media (prefers-reduced-motion: reduce) {
  .tl-drift, .tl-plot::after, .tl-flow, .tl-head.tl-reporting, .tl-pulse.tl-reporting, .tl-cell.tl-new, .tl-ev.tl-new,
  .tl-model, .tl-wait.tl-open { animation:none; }
}
</style>"""


def seconds_of(text):
    """An ISO time of the portal, with any number of digits, as seconds."""
    found = re.fullmatch(r"(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(\.\d+)?Z", text)
    whole = datetime.strptime(found[1], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc)
    return whole.timestamp() + (float(found[2]) if found[2] else 0.0)


def clock_of(at, with_seconds=True):
    local = datetime.fromtimestamp(at).astimezone()
    return local.strftime("%H:%M:%S" if with_seconds else "%H:%M")


def length_of(seconds):
    """A length of time as every page writes it, cut to whole seconds."""
    whole = max(0, int(seconds))
    if whole < 60:
        return f"{whole} s"
    if whole < 3600:
        return f"{whole // 60} min"
    if whole < 86400:
        return f"{whole // 3600} h {whole % 3600 // 60} min"
    return f"{whole // 86400} d {whole % 86400 // 3600} h"


def run_name(run):
    if "subAgentId" not in run:
        return "main"
    return run.get("subAgentType", "sub-agent")


def run_key(session_number, run):
    return f"{session_number}|{run.get('subAgentId', 'main')}"


class Watch:
    """What changed in each run between two asks, by the 5 seconds it was reported in."""

    def __init__(self, portal, project, state_file):
        self.portal = portal
        self.project = project
        self.state_file = state_file
        self.lock = threading.Lock()
        self.since = None
        self.before = {}
        self.busy = {}
        self._read_state()

    def _read_state(self):
        if self.state_file is None:
            return
        try:
            with open(self.state_file, encoding="utf-8") as file:
                state = json.load(file)
        except (OSError, ValueError):
            return
        # A gap in the watching would read as quiet, so an old state is dropped.
        if time.time() - state.get("savedAt", 0) > 3 * STEP_S:
            return
        self.since = state["since"]
        self.before = state["before"]
        self.busy = {
            key: {int(step): (cell + [0])[:4] for step, cell in steps.items()} for key, steps in state["busy"].items()
        }

    def _write_state(self):
        if self.state_file is None:
            return
        state = {"savedAt": time.time(), "since": self.since, "before": self.before, "busy": self.busy}
        try:
            with open(self.state_file, "w", encoding="utf-8") as file:
                json.dump(state, file)
        except OSError:
            pass

    def ask(self):
        return json.loads(fetch(f"{self.portal}/api/projects/{self.project}/activity")[2])

    def ask_questions(self):
        """Every question the project's sessions asked the human, oldest first."""
        return json.loads(fetch(f"{self.portal}/api/projects/{self.project}/questions")[2])["questions"]

    def take(self, answer):
        now = seconds_of(answer["asOf"])
        with self.lock:
            first = self.since is None
            if first:
                self.since = now
            for session in answer["sessions"]:
                number = session["session"]["number"]
                for run in session["runs"]:
                    self._take_run(run_key(number, run), run, first)
            for steps in self.busy.values():
                for step in [step for step in steps if step < now - KEPT_S]:
                    del steps[step]
            self._write_state()

    def _take_run(self, key, run, first):
        usage = run.get("usage", [])
        tool = run.get("lastToolRun") or {}
        seen = {
            "requests": sum(part.get("requests", 0) for part in usage),
            "output": sum(part.get("outputTokens", 0) for part in usage),
            "report": run.get("lastReportAt"),
            "toolAt": tool.get("madeAt"),
        }
        before = self.before.get(key)
        self.before[key] = seen
        if seen["report"] is None:
            return
        if before is None:
            if first:
                return
            before = {"requests": 0, "output": 0, "report": None, "toolAt": None}
        requests = seen["requests"] - before["requests"]
        new_tool = seen["toolAt"] is not None and seen["toolAt"] != before["toolAt"]
        if requests <= 0 and not new_tool and seen["report"] == before["report"]:
            return
        step = int(seconds_of(seen["report"]) // STEP_S * STEP_S)
        cell = self.busy.setdefault(key, {}).setdefault(step, [0, 0, [], 0])
        cell[3] = time.time()
        cell[0] += max(0, requests)
        cell[1] += max(0, seen["output"] - before["output"])
        if new_tool and tool.get("tool") not in cell[2]:
            cell[2].append(tool.get("tool"))

    def keep_asking(self):
        while True:
            started = time.monotonic()
            try:
                self.take(self.ask())
            except (OSError, ValueError, KeyError):
                pass
            time.sleep(max(0.5, STEP_S - (time.monotonic() - started)))


class Timeline:
    """The panel: a lane for each live session, over the last minutes."""

    def __init__(self, answer, watch, project, shown):
        window_min, models = shown
        self.answer = answer
        self.questions = watch.ask_questions()
        self.watch = watch
        self.project = project
        self.window_min = window_min
        # Whether each run's model and effort are written in its lane.
        self.models = models
        self.end = seconds_of(answer["asOf"])
        self.span = window_min * 60
        self.start = self.end - self.span

    def at(self, moment):
        return (moment - self.start) / self.span * 100

    def render(self):
        sessions = self.answer["sessions"]
        running = sum(
            1 for session in sessions for run in session["runs"] if "subAgentId" in run and "finishedAt" not in run
        )
        count = (
            f"{len(sessions)} {'session' if len(sessions) == 1 else 'sessions'} live, "
            f"{running} {'sub-agent' if running == 1 else 'sub-agents'} running"
        )
        if not sessions:
            body = '<p class="muted">No session is live.</p>'
        else:
            lanes = "\n".join(self.lane(session) for session in sessions)
            body = f"{self.top()}\n{self.axis()}\n{lanes}\n{self.legend()}"
        step = STEP_S / self.span * 100
        return (
            f'<section class="panel tl" style="--tl-step:{step:.4f}%"><h2>Timeline '
            f'<span class="count">{count}</span></h2><div class="panel-body">\n{body}\n</div></section>\n'
        )

    def top(self):
        parts = []
        for minutes in WINDOWS_MIN:
            if minutes == self.window_min:
                parts.append(f"<strong>{minutes} min</strong>")
            else:
                parts.append(f'<a href="{self.address(minutes, self.models)}">{minutes} min</a>')
        # The switch for the models: the one that holds is plain and lit, the other a link.
        models = []
        for word, shown in (("shown", True), ("hidden", False)):
            if shown == self.models:
                models.append(f"<strong>{word}</strong>")
            else:
                models.append(f'<a href="{self.address(self.window_min, shown)}">{word}</a>')
        since = self.watch.since
        watched = "" if since is None else f" It has watched since {clock_of(since)}."
        return (
            f'<div class="tl-top"><span>The last<span class="tl-windows">{"".join(parts)}</span>'
            f'<span class="tl-switch">Models<span class="tl-windows">{"".join(models)}</span></span></span>'
            f'<span class="muted">A sample, not the portal.{watched}</span></div>'
        )

    def address(self, minutes, models):
        """The page with those minutes, and with the models shown or hidden."""
        hidden = "" if models else "&models=hidden"
        return f"/projects/{self.project}/activity?window={minutes}{hidden}"

    def ticks(self):
        every = 30 if self.window_min <= 2 else 60 if self.window_min <= 10 else 300
        first = int(self.start // every + 1) * every
        return list(range(first, int(self.end) + 1, every))

    def tick_lines(self):
        return "".join(f'<i class="tl-tick" style="left:{self.at(tick):.3f}%"></i>' for tick in self.ticks())

    def axis(self):
        times = "".join(
            f'<span class="tl-time" style="left:{self.at(tick):.3f}%">{clock_of(tick, self.window_min <= 2)}</span>'
            for tick in self.ticks()
            if 4 < self.at(tick) < 96
        )
        return (
            '<div class="tl-row tl-axis"><div class="tl-label"></div>'
            f'<div class="tl-plot"><div class="tl-drift">{times}</div></div>'
            '<div class="tl-last muted">Last report</div></div>'
        )

    def reporting(self, run):
        return (
            "finishedAt" not in run
            and "lastReportAt" in run
            and self.end - seconds_of(run["lastReportAt"]) <= REPORTING_S
        )

    def lane(self, session):
        number = session["session"]["number"]
        runs = [
            run
            for run in session["runs"]
            if "finishedAt" not in run or seconds_of(run["finishedAt"]) >= self.start
        ]
        rows = "\n".join(self.run_row(number, run) for run in runs)
        quiet = " tl-quiet" if "item" not in session else ""
        return f'<div class="tl-lane{quiet}">\n{self.who(session)}\n{self.events_row(number)}\n{rows}\n</div>'

    def who(self, session):
        number = session["session"]["number"]
        item = session.get("item")
        if item is None:
            holds = '<span class="muted">holds nothing</span>'
            held = ""
        else:
            colour = KIND_COLOURS.get(item["kind"], "grey")
            holds = (
                f'<a href="/projects/{self.project}/items/{html.escape(item["id"])}">{html.escape(item["id"])}</a> '
                f'<span class="mark {colour}">{html.escape(item["kind"])}</span> '
                f'<span class="tl-title">{html.escape(item["title"])}</span>'
            )
            length = length_of(self.end - seconds_of(session["heldSince"]))
            held = f'<span class="tl-held muted">held for {length}</span>'
        beat = " tl-reporting" if any(self.reporting(run) for run in session["runs"]) else ""
        told = "A run of it reported in the last 15 seconds." if beat else "No run of it reported in the last 15 seconds."
        # A session has at most one question that waits: asking again closes the one before.
        waiting = [
            question for question in self.questions if question["session"] == number and question["state"] == "open"
        ]
        waits = ""
        if waiting:
            length = length_of(self.end - seconds_of(waiting[-1]["askedAt"]))
            waits = f'<span class="tl-waits">? waits for your answer, for {length}</span>'
        return (
            f'<div class="tl-who"><span class="tl-pulse{beat}" title="{told}"></span>'
            f"<strong>Session {number}</strong> {holds}{waits}{held}</div>"
        )

    def events_row(self, number):
        entries = [
            entry
            for entry in self.answer["feed"]
            if entry.get("session") == number
            and entry["what"] not in NOT_MARKED
            and seconds_of(entry["at"]) >= self.start
        ]
        entries.sort(key=lambda entry: seconds_of(entry["at"]))
        marks = []
        last_place = None
        shift = 0
        for entry in entries:
            moment = seconds_of(entry["at"])
            place = self.at(moment)
            # Marks that would lie on each other step up and down.
            shift = (shift + 1) % 3 if last_place is not None and place - last_place < 1.6 else 0
            last_place = place
            sign, word, colour = EVENT_MARKS.get(entry["what"], OTHER_EVENT)
            said = entry.get("text") or entry.get("message") or entry.get("itemTitle") or ""
            item = entry.get("item") or ", ".join(entry.get("items", []))
            told = " · ".join(part for part in (clock_of(moment), word, item, said[:140]) if part)
            level = ("", " tl-up", " tl-down")[shift] + (" tl-new" if self.end - moment <= NEW_S else "")
            marks.append(
                f'<span class="tl-ev {colour}{level}" style="left:{place:.3f}%" title="{html.escape(told)}">{sign}</span>'
            )
        return (
            '<div class="tl-row tl-events"><div class="tl-label muted">what happened</div>'
            f'<div class="tl-plot"><div class="tl-drift">{self.tick_lines()}{self.waits(number)}{"".join(marks)}</div></div>'
            '<div class="tl-last"></div></div>'
        )

    def waits(self, number):
        """A band for each question of the session, from when it was asked to its answer.

        A question that still waits has a band that goes on past the right
        edge, and moves. One that was closed with no answer ends with a cross.
        """
        drawn = []
        for question in self.questions:
            if question["session"] != number:
                continue
            asked = seconds_of(question["askedAt"])
            ended_at = question.get("answeredAt") or question.get("closedAt")
            ended = seconds_of(ended_at) if ended_at else None
            if ended is not None and ended < self.start:
                continue
            start = max(asked, self.start)
            until = ended if ended is not None else self.end + 4 * STEP_S
            first_line = question["text"].strip().splitlines()[0][:140] if question["text"].strip() else ""
            name = f"Question {question['number']}"
            open_ = " tl-open" if ended is None else ""
            waited = length_of((ended if ended is not None else self.end) - asked)
            drawn.append(
                f'<i class="tl-wait{open_}" style="left:{self.at(start):.3f}%;width:{self.at(until) - self.at(start):.3f}%" '
                f'title="{html.escape(f"{name} · waited {waited} · {first_line}")}"></i>'
            )
            if asked >= self.start:
                new = " tl-new" if self.end - asked <= NEW_S else ""
                drawn.append(
                    f'<span class="tl-ev tl-q{new}" style="left:{self.at(asked):.3f}%" '
                    f'title="{html.escape(f"{clock_of(asked)} · {name} asked · {first_line}")}">?</span>'
                )
            # Asking again closes the question before at the same moment: the next "?" stands there.
            if ended is not None and question.get("closedBecause") != "asked-again":
                answered = question["state"] == "answered"
                sign = "↵" if answered else "×"
                where = {"telegram": "on Telegram", "terminal": "at the terminal"}.get(question.get("where"), "")
                said = f"answered {where}: {question.get('answer', '')[:140]}" if answered else "closed with no answer"
                new = " tl-new" if self.end - ended <= NEW_S else ""
                drawn.append(
                    f'<span class="tl-ev tl-q{new}" style="left:{self.at(ended):.3f}%" '
                    f'title="{html.escape(f"{clock_of(ended)} · {name} {said}")}">{sign}</span>'
                )
        return "".join(drawn)

    def run_row(self, number, run):
        name = run_name(run)
        colour = RUN_COLOURS.get(name, "grey")
        started = max(seconds_of(run["startedAt"]), self.start)
        finished = "finishedAt" in run
        # A running run's bar reaches past "now", so that the drift opens no gap.
        ended = seconds_of(run["finishedAt"]) if finished else self.end + 4 * STEP_S
        parts = [self.tick_lines()]
        since = self.watch.since
        if since is not None and since > started:
            unknown_end = min(since, ended)
            parts.append(
                f'<i class="tl-unknown" style="left:{self.at(started):.3f}%;width:{self.at(unknown_end) - self.at(started):.3f}%" '
                'title="Before the sample watched: how busy the run was is not known."></i>'
            )
        parts.append(
            f'<i class="tl-bar" style="left:{self.at(started):.3f}%;width:{self.at(ended) - self.at(started):.3f}%"></i>'
        )
        reporting = self.reporting(run)
        if reporting:
            flow_start = max(started, self.end - 0.4 * self.span)
            parts.append(
                f'<i class="tl-flow" style="left:{self.at(flow_start):.3f}%;width:{self.at(ended) - self.at(flow_start):.3f}%"></i>'
            )
        width = STEP_S / self.span * 100
        with self.watch.lock:
            steps = dict(self.watch.busy.get(run_key(number, run), {}))
        for step, (requests, output, tools, changed) in sorted(steps.items()):
            if step + STEP_S <= self.start:
                continue
            opacity = 0.45 if output == 0 else 0.65 if output < 500 else 0.85 if output < 2000 else 1
            told = [clock_of(step)]
            if requests:
                told.append(f"{requests} model {'request' if requests == 1 else 'requests'}, {output:,} output tokens")
            if tools:
                told.append(", ".join(tool for tool in tools if tool))
            new = " tl-new" if time.time() - changed <= NEW_S else ""
            parts.append(
                f'<i class="tl-cell{new}" style="left:{self.at(step):.3f}%;width:{width:.3f}%;opacity:{opacity}" '
                f'title="{html.escape(" · ".join(told))}"></i>'
            )
        if finished:
            head = ""
        elif reporting:
            head = '<i class="tl-head tl-reporting" title="It reported in the last 15 seconds."></i>'
        else:
            head = '<i class="tl-head" title="Running, with no report in the last 15 seconds."></i>'
        if "lastReportAt" not in run:
            last = '<span class="muted">no data</span>'
        elif finished:
            last = f'<span class="muted">finished {clock_of(seconds_of(run["finishedAt"]))}</span>'
        else:
            last = f"{length_of(self.end - seconds_of(run['lastReportAt']))} ago"
        return (
            f'<div class="tl-row tl-run"><div class="tl-label"><span class="mark {colour}">{html.escape(name)}</span></div>'
            f'<div class="tl-plot {colour}"><div class="tl-drift">{"".join(parts)}</div>{head}'
            f"{self.model_text(run, finished)}</div>"
            f'<div class="tl-last">{last}</div></div>'
        )

    def model_text(self, run, finished):
        """The run's models and efforts, the one with the most requests first.

        The text goes from the lane's left end to its right end and back. The
        page is put in place anew every 5 seconds, so the text starts where
        the clock says it is by now, and not at the left again.
        """
        usage = sorted(run.get("usage", []), key=lambda part: -part.get("requests", 0))
        if not usage or not self.models:
            return ""
        names = []
        for part in usage:
            model = part.get("model", "").removeprefix("claude-")
            effort = part.get("effort")
            names.append(html.escape(f"{model} · {effort}" if effort else model))
        words = names[0] + "".join(f'<span class="tl-also"> + {name}</span>' for name in names[1:])
        told = html.escape(
            ", ".join(
                f"{name}: {part.get('requests', 0):,} model requests" for name, part in zip(names, usage, strict=True)
            )
        )
        if finished:
            return f'<span class="tl-model tl-over" title="{told}">{words}</span>'
        gone = time.time() % (2 * SWAY_S)
        return (
            f'<span class="tl-model" style="--tl-sway:{SWAY_S}s;animation-delay:-{gone:.2f}s" '
            f'title="{told}">{words}</span>'
        )

    def legend(self):
        signs = " ".join(
            f'<span><span class="{colour}">{sign}</span> {word}</span>'
            for sign, word, colour in (
                EVENT_MARKS["item-claimed"],
                EVENT_MARKS["item-finished"],
                EVENT_MARKS["finding-recorded"],
                EVENT_MARKS["defect-filed"],
                EVENT_MARKS["commit-recorded"],
                EVENT_MARKS["note-added"],
            )
        )
        return (
            '<div class="tl-legend muted">'
            '<span><span class="tl-swatch blue"><i class="tl-bar" style="top:0;bottom:0"></i></span>a run, from its start to its end</span>'
            '<span><span class="tl-swatch blue"><i class="tl-cell" style="left:0;width:30%;opacity:.45"></i>'
            '<i class="tl-cell" style="left:35%;width:30%;opacity:.75"></i><i class="tl-cell" style="left:70%;width:30%"></i></span>'
            "it reported in those 5 seconds, brighter with more output</span>"
            '<span><span class="tl-swatch"><i class="tl-unknown"></i></span>before the sample watched</span>'
            f"{signs}"
            '<span><span class="tl-swatch green" style="width:.75em;margin-right:.8em"><i class="tl-head tl-reporting" style="right:0"></i></span>'
            "it reported in the last 15 seconds</span>"
            '<span><span class="tl-swatch"><i class="tl-wait tl-open" style="top:0;bottom:0"></i></span>'
            '<span class="tl-waits">?</span> a question waits for your answer, to its answer <span class="tl-waits">↵</span></span>'
            "<span>The right edge is now. A report comes after the work it tells of.</span>"
            "</div>"
        )


def fetch(address):
    """The status, the content type and the body of a GET, an error's too."""
    try:
        with urllib.request.urlopen(address, timeout=10) as response:
            return response.status, response.headers.get("Content-Type", "text/plain"), response.read()
    except urllib.error.HTTPError as error:
        return error.code, error.headers.get("Content-Type", "text/plain"), error.read()


def handler_for(watch):
    activity_path = f"/projects/{watch.project}/activity"

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def answer(self, status, content_type, body):
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            address = urlsplit(self.path)
            try:
                if address.path == activity_path:
                    self.answer(*self.sample_page(address))
                else:
                    self.answer(*fetch(watch.portal + self.path))
            except OSError as error:
                self.answer(502, "text/plain; charset=utf-8", f"The portal does not answer: {error}\n".encode())

        def sample_page(self, address):
            status, content_type, body = fetch(watch.portal + address.path)
            page = body.decode("utf-8")
            if status != 200 or WORK_PANEL not in page:
                return status, content_type, body
            asked = parse_qs(address.query).get("window", [""])[0]
            window = int(asked) if asked.isdigit() and int(asked) in WINDOWS_MIN else DEFAULT_WINDOW_MIN
            models = parse_qs(address.query).get("models", [""])[0] != "hidden"
            panel = Timeline(watch.ask(), watch, watch.project, (window, models)).render()
            page = page.replace(WORK_PANEL, STYLE + panel + WORK_PANEL, 1)
            return 200, content_type, page.encode("utf-8")

        def do_POST(self):
            self.answer(405, "text/plain; charset=utf-8", b"The sample changes nothing.\n")

    return Handler


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--portal", default="http://127.0.0.1:4270", help="the running portal")
    parser.add_argument("--project", default="AP", help="the project's key")
    parser.add_argument("--port", type=int, default=4290, help="the port the sample answers on")
    parser.add_argument("--state", default=None, help="a file that keeps what was watched over a restart")
    arguments = parser.parse_args()
    watch = Watch(arguments.portal, arguments.project, arguments.state)
    threading.Thread(target=watch.keep_asking, daemon=True).start()
    server = ThreadingHTTPServer(("127.0.0.1", arguments.port), handler_for(watch))
    print(f"http://127.0.0.1:{arguments.port}/projects/{arguments.project}/activity", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
