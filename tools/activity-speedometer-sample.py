#!/usr/bin/env python3
"""A sample of the Activity page with a speedometer in its timeline.

It is a sample to look at, not a part of the portal. It shows the running
portal's own Activity page with three things added to the panel "Timeline":
how fast the project spends now, a trace of that over the panel's minutes,
and each live session's own figure. Every other address is passed on to the
portal, so the links work. It changes nothing: only GET is answered.

The figures come from the portal's record: the model requests of the log,
each with its estimated money, its output tokens and the time it was made.
A rate is what was spent in the 60 seconds before a moment.

    python3 tools/activity-speedometer-sample.py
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
RATE_S = 60
WINDOWS_MIN = (2, 5, 10, 30)
DEFAULT_WINDOW_MIN = 2
# The requests are asked for again from a little before the newest one known,
# since a report is recorded some seconds after it was made.
ASK_AGAIN_S = 30
TRACE_HEIGHT = 30
# The trace's top is the window's peak, and never less than this, so that a
# quiet stretch does not draw as a busy one.
LEAST_TOP_USD = 0.10

TOP_ROW = '<div class="tl-top">'
AXIS_ROW_END = '<div class="tl-last muted">Last report</div></div>'
LEGEND = '<div class="tl-legend muted">'
WHO = re.compile(r'(<div class="tl-who">.*?href="/projects/[^/]+/sessions/(\d+)".*?)(</div>)', re.S)

STYLE = """<style>
.sp-now { margin-left:auto; white-space:nowrap; }
.sp-now strong { font-size:1.3rem; font-weight:650; letter-spacing:.01em; }
.sp-now .sp-out { font-size:1rem; font-weight:600; color:var(--fg); }
.sp-now .sp-sep { margin:0 .7em; color:var(--line); }
.sp-note { font-size:.75rem; margin:0 0 .4em; }
.tl-row.sp-row { margin:.15rem 0 .35rem; }
.tl-row.sp-row .tl-plot { height:30px; }
.sp-trace { position:absolute; inset:0; width:100%; height:100%; overflow:visible; }
.sp-trace .sp-area { fill:var(--fg); opacity:.13; }
.sp-trace .sp-line { fill:none; stroke:var(--fg); stroke-width:2; stroke-linejoin:round;
  vector-effect:non-scaling-stroke; opacity:.9; }
.sp-trace .sp-hit { fill:transparent; }
.sp-trace .sp-hit:hover { fill:var(--fg); opacity:.12; }
.sp-row .tl-label { line-height:1.2; }
.sp-peak { display:block; font-size:.7rem; font-variant-numeric:tabular-nums; }
.sp-base { position:absolute; left:0; right:0; bottom:0; height:1px; background:var(--line); opacity:.5; }
.sp-figure { font-size:.85rem; font-weight:600; white-space:nowrap; font-variant-numeric:tabular-nums; }
.tl-who .sp-rate { margin-left:auto; padding-left:1.2em; font-size:.8rem; white-space:nowrap;
  font-variant-numeric:tabular-nums; min-width:6.6rem; text-align:right; }
.tl-who .tl-held + .sp-rate, .tl-who .tl-waits + .sp-rate { margin-left:0; }
.tl-who .sp-rate strong { color:var(--fg); font-weight:600; }
.tl-who .sp-rate.sp-none strong { color:var(--muted); font-weight:400; }
.sp-swatch { display:inline-block; width:1.6em; height:.75em; margin-right:.35em; vertical-align:baseline;
  border-bottom:2px solid var(--fg); background:linear-gradient(to top, #f2f5f822, #f2f5f822); }
</style>
"""


def seconds_of(text):
    """A time of the record, such as 2026-12-09T23:36:43.648Z, in seconds."""
    found = re.match(r"(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(\.\d+)?Z", text)
    whole = datetime.strptime(found[1], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc)
    return whole.timestamp() + float(found[2] or 0)


def record_time(seconds):
    return datetime.fromtimestamp(seconds, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def clock_of(seconds):
    return datetime.fromtimestamp(seconds).strftime("%H:%M:%S")


def money(usd):
    return f"${usd:,.2f}"


def tokens(count):
    return f"{round(count):,}"


def fetch(address):
    """The status, the content type and the body of a GET, an error's too."""
    try:
        with urllib.request.urlopen(address, timeout=10) as response:
            return response.status, response.headers.get("Content-Type", "text/plain"), response.read()
    except urllib.error.HTTPError as error:
        return error.code, error.headers.get("Content-Type", "text/plain"), error.read()


class Requests:
    """The model requests of the last minutes, read from the portal's log."""

    def __init__(self, portal, project):
        self.address = f"{portal}/api/projects/{project}/events"
        self.lock = threading.Lock()
        self.known = {}
        self.newest = None
        self.oldest_asked = None

    def read(self, since):
        """Every known request made at or after `since`: (made, session, usd, output)."""
        with self.lock:
            if self.oldest_asked is None or since < self.oldest_asked or self.newest is None:
                ask_from = since
                self.oldest_asked = since
            else:
                ask_from = max(self.oldest_asked, self.newest - ASK_AGAIN_S)
            status, _, body = fetch(f"{self.address}?from={record_time(ask_from - 1)}")
            if status == 200:
                for event in json.loads(body)["events"]:
                    if event["kind"] != "model-request-reported":
                        continue
                    details = event["details"]
                    made = seconds_of(details["madeAt"])
                    self.known[event["sequence"]] = (
                        made,
                        event["actor"].get("session"),
                        details.get("costUsd") or 0,
                        details.get("outputTokens") or 0,
                    )
                    self.newest = made if self.newest is None else max(self.newest, made)
            return [request for request in self.known.values() if request[0] >= since]


class Speed:
    """What was spent in the 60 seconds before a moment, for the project and for each session."""

    def __init__(self, requests, start, end):
        self.requests = requests
        self.start = start
        self.end = end

    def rate(self, at, session=None):
        usd = 0
        output = 0
        for made, by, cost, written in self.requests:
            if at - RATE_S < made <= at and (session is None or by == session):
                usd += cost
                output += written
        return usd, output

    def moments(self):
        """The end of each 5 seconds of the window, and then now."""
        first = (int(self.start) // STEP_S) * STEP_S
        steps = []
        at = first
        while at < self.end:
            steps.append(at)
            at += STEP_S
        steps.append(self.end)
        return steps

    def share(self, at):
        return 100 * (at - self.start) / (self.end - self.start)

    def now_text(self):
        usd, output = self.rate(self.end)
        said = "The estimated money and the output tokens of the model requests of the last 60 seconds, of every session of the project and its sub-agents."
        return (
            f'<span class="sp-now" title="{html.escape(said)}"><span class="muted">Spending now</span> '
            f"<strong>{money(usd)}</strong> a minute <span class=\"muted\">(estimate)</span>"
            f'<span class="sp-sep">·</span><span class="sp-out">{tokens(output)}</span> output tokens a minute</span>'
        )

    def trace_row(self):
        moments = self.moments()
        rates = [self.rate(at) for at in moments]
        peak = max(usd for usd, _ in rates)
        top = max(peak, LEAST_TOP_USD) * 1.08
        points = [(self.share(at), TRACE_HEIGHT * (1 - usd / top)) for at, (usd, _) in zip(moments, rates)]
        line = " ".join(f"{x:.3f},{y:.2f}" for x, y in points)
        area = f"{points[0][0]:.3f},{TRACE_HEIGHT} {line} {points[-1][0]:.3f},{TRACE_HEIGHT}"
        width = 100 * STEP_S / (self.end - self.start)
        hits = "".join(
            f'<rect class="sp-hit" x="{self.share(at) - width / 2:.3f}" y="0" width="{width:.3f}" height="{TRACE_HEIGHT}">'
            f"<title>{clock_of(at)} · {money(usd)} a minute · {tokens(output)} output tokens a minute</title></rect>"
            for at, (usd, output) in zip(moments, rates)
        )
        usd_now, _ = rates[-1]
        return (
            '<div class="tl-row sp-row"><div class="tl-label muted">spending'
            f'<span class="sp-peak">at most {money(peak)} a minute</span></div>'
            '<div class="tl-plot"><i class="sp-base"></i>'
            '<div class="tl-drift">'
            f'<svg class="sp-trace" viewBox="0 0 100 {TRACE_HEIGHT}" preserveAspectRatio="none" role="img" '
            f'aria-label="Estimated money a minute over the panel\'s minutes, now {money(usd_now)}, at most {money(peak)}">'
            f'<polygon class="sp-area" points="{area}"/><polyline class="sp-line" points="{line}"/>{hits}</svg>'
            "</div></div>"
            f'<div class="tl-last sp-figure">{money(usd_now)}<span class="muted" style="font-weight:400"> a min</span></div></div>\n'
        )

    def lane_text(self, session):
        usd, output = self.rate(self.end, session)
        said = f"Session {session} · {money(usd)} a minute · {tokens(output)} output tokens a minute, over the last 60 seconds (estimate)"
        quiet = " sp-none" if usd < 0.005 else ""
        return (
            f'<span class="sp-rate muted{quiet}" title="{html.escape(said)}">'
            f"<strong>{money(usd)}</strong> a minute</span>"
        )


def with_speedometer(page, speed):
    top_end = page.find("</div>", page.find(TOP_ROW))
    page = page[:top_end] + speed.now_text() + page[top_end:]
    note = '<p class="sp-note muted">A sample, not the portal: the speedometer is drawn by a program beside it.</p>\n'
    axis_end = page.find(AXIS_ROW_END) + len(AXIS_ROW_END)
    page = page[:axis_end] + "\n" + speed.trace_row() + page[axis_end:]
    page = page.replace(TOP_ROW, note + TOP_ROW, 1)
    page = WHO.sub(lambda found: found[1] + speed.lane_text(int(found[2])) + found[3], page)
    legend = (
        '<span><span class="sp-swatch"></span>spending: the estimated money of the model requests '
        "of the 60 seconds before, as money a minute</span>"
    )
    return page.replace(LEGEND, LEGEND + legend, 1).replace("</head>", STYLE + "</head>", 1)


def handler_for(portal, project, requests):
    activity_path = f"/projects/{project}/activity"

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
                    self.answer(*fetch(portal + self.path))
            except OSError as error:
                self.answer(502, "text/plain; charset=utf-8", f"The portal does not answer: {error}\n".encode())

        def sample_page(self, address):
            asked = parse_qs(address.query).get("minutes", [""])[0]
            minutes = int(asked) if asked.isdigit() and int(asked) in WINDOWS_MIN else DEFAULT_WINDOW_MIN
            end = time.time()
            start = end - minutes * 60
            made = requests.read(start - RATE_S - STEP_S)
            end = time.time()
            start = end - minutes * 60
            status, content_type, body = fetch(portal + self.path)
            page = body.decode("utf-8")
            if status != 200 or AXIS_ROW_END not in page:
                return status, content_type, body
            return 200, content_type, with_speedometer(page, Speed(made, start, end)).encode("utf-8")

        def do_POST(self):
            self.answer(405, "text/plain; charset=utf-8", b"The sample changes nothing.\n")

    return Handler


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--portal", default="http://127.0.0.1:4270", help="the running portal")
    parser.add_argument("--project", default="AP", help="the project's key")
    parser.add_argument("--port", type=int, default=4290, help="the port the sample answers on")
    arguments = parser.parse_args()
    requests = Requests(arguments.portal, arguments.project)
    server = ThreadingHTTPServer(("127.0.0.1", arguments.port), handler_for(arguments.portal, arguments.project, requests))
    print(f"http://127.0.0.1:{arguments.port}/projects/{arguments.project}/activity", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
