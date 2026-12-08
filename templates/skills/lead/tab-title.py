#!/usr/bin/env python3
"""The tab's title of the Agents Portal.

It sets the title of the terminal tab that this session's Claude Code runs in,
from what the portal records of the session: its number and its name, or that
it handed off. The /lead and /handoff skills run it, from the top of the
repository:

    python3 .claude/skills/lead/tab-title.py 44

Python 3.9 or newer, with its own library alone. It asks the portal for the
session once, and the terminal is looked for only after the portal answered.
Whatever happens, it prints one line and the session goes on.

docs/design/session-names.md, "The terminal's tab reads the session's number
and name (AP-180)", has the rules.
"""

from __future__ import annotations

import contextlib
import json
import math
import os
import re
import subprocess
import sys
import threading
import urllib.error
import urllib.request
from pathlib import Path
from typing import Optional

MCP_FILE_NAME = ".mcp.json"
MCP_SERVER_NAME = "agents-portal"
MCP_URL = re.compile(r"^(?P<address>https?://.+)/mcp/(?P<project>[^/]+)$")
SESSION_NUMBER = r"[1-9][0-9]*"
FOLDERS_BETWEEN_TOP_AND_SCRIPT = 3

PORTAL_TIMEOUT_VARIABLE = "TAB_TITLE_PORTAL_TIMEOUT_SECONDS"
DEFAULT_PORTAL_TIMEOUT_SECONDS = 3.0
PS_TIMEOUT_VARIABLE = "TAB_TITLE_PS_TIMEOUT_SECONDS"
DEFAULT_PS_TIMEOUT_SECONDS = 2.0
MOST_SECONDS = 60.0

MOST_PROCESSES = 20
FIRST_PROCESSES = (0, 1)
CLAUDE_CODE = "claude"
PS_LINE = re.compile(r"\s*(?P<parent>[0-9]+)\s+(?P<terminal>\S+)\s+(?P<name>.*?)\s*", re.ASCII)
TAB_TERMINAL = re.compile(r"pts/[0-9]+", re.ASCII)
DEVICE_FOLDER = "/dev"

TITLE_LENGTH = 60
REFUSED_LINE_LENGTH = 200
CANNOT_BE_SHOWN = re.compile(r"[\x00-\x1f\x7f-\x9f\u2028\u2029\ud800-\udfff]")
TITLE_START = b"\x1b]0;"
TITLE_END = b"\x07"

ENDED = 0
BAD_ARGUMENT = 2

BAD_ARGUMENT_LINE = "Give the session's number, a whole number from 1, and nothing else."
BAD_REGISTRATION_LINE = (
    f"{MCP_FILE_NAME} at the top of the repository has no url of the server "
    f"{MCP_SERVER_NAME} that ends in /mcp/{{project}}."
)
NOT_ANSWERED_LINE = "The portal did not answer: the tab's title is not set."
NO_TERMINAL_LINE = "No terminal found: the tab's title is not set."


class Stop(Exception):
    """Ends the script with one line, and the status it ends with."""

    def __init__(self, line: str, status: int = ENDED) -> None:
        super().__init__(line)
        self.line = line
        self.status = status


def main(arguments: list[str]) -> int:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    try:
        number = number_of(arguments)
        registration = Registration.from_mcp_file(top_of_repository())
        title = title_for(Portal(registration).session_of(number), number)
        Terminal.of_this_process().write_title(title)
    except Stop as stop:
        print(stop.line)
        return stop.status
    print(f"Tab title set: {title}")
    return ENDED


def number_of(arguments: list[str]) -> str:
    """The number as given: a number too long for Python's int is still one the portal can refuse."""
    if len(arguments) != 1 or re.fullmatch(SESSION_NUMBER, arguments[0], re.ASCII) is None:
        raise Stop(BAD_ARGUMENT_LINE, BAD_ARGUMENT)
    return arguments[0]


def top_of_repository() -> Path:
    """The script lies in .claude/skills/lead, below the top."""
    return Path(os.path.abspath(__file__)).parents[FOLDERS_BETWEEN_TOP_AND_SCRIPT]


class Registration:
    """Where the portal's API is, and the project this repository belongs to."""

    def __init__(self, api: str, project: str) -> None:
        self.api = api
        self.project = project

    @classmethod
    def from_mcp_file(cls, top: Path) -> Registration:
        try:
            servers = json.loads((top / MCP_FILE_NAME).read_text(encoding="utf-8"))["mcpServers"]
            match = MCP_URL.match(servers[MCP_SERVER_NAME]["url"])
        except (OSError, ValueError, KeyError, TypeError, RecursionError):
            match = None
        if match is None:
            raise Stop(BAD_REGISTRATION_LINE)
        return cls(match["address"] + "/api", match["project"])


class Answer:
    def __init__(self, status: int, text: str) -> None:
        self.status = status
        self.text = text

    def session(self) -> Optional[dict]:
        """The session the answer holds, or None when it holds none the script can read."""
        with contextlib.suppress(ValueError, KeyError, TypeError, AttributeError, RecursionError):
            session = json.loads(self.text)["session"]
            if is_readable(session):
                return session
        return None

    def refusal(self) -> str:
        """The portal's line, from {"refusal": ...}, else the status and the text, on one line."""
        return " ".join(self.refusal_text().split())[:REFUSED_LINE_LENGTH]

    def refusal_text(self) -> str:
        with contextlib.suppress(ValueError, KeyError, TypeError, RecursionError):
            refusal = json.loads(self.text)["refusal"]
            if isinstance(refusal, str):
                return refusal
        return f"{self.status} {self.text}"


class Portal:
    """The portal's address of one session. The call goes straight to it, whatever proxy is set."""

    def __init__(self, registration: Registration) -> None:
        self.sessions_address = f"{registration.api}/projects/{registration.project}/sessions"
        self.opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
        self.timeout = seconds_from(PORTAL_TIMEOUT_VARIABLE, DEFAULT_PORTAL_TIMEOUT_SECONDS)

    def session_of(self, number: str) -> dict:
        """The session as the portal answered it; a redirect is not followed, and counts as no answer."""
        answer = self.call(number)
        if answer is not None and 400 <= answer.status < 500:
            raise Stop(f"The portal refused: {answer.refusal()}")
        if answer is None or not 200 <= answer.status < 300:
            raise Stop(NOT_ANSWERED_LINE)
        session = answer.session()
        if session is None:
            raise Stop(NOT_ANSWERED_LINE)
        return session

    def call(self, number: str) -> Optional[Answer]:
        """The answer, or None when there was none within the limit in all.

        urllib's own timeout is for each wait for data, so the call runs in a
        thread of its own that is given up on once the limit is past.
        """
        outcome: list = []
        caller = threading.Thread(target=lambda: outcome.append(self.attempt(number)), daemon=True)
        caller.start()
        caller.join(self.timeout)
        return outcome[0] if outcome else None

    def attempt(self, number: str) -> Optional[Answer]:
        """Whatever fails, a url urllib cannot read included, counts as not answered."""
        try:
            return self.answer_to(urllib.request.Request(f"{self.sessions_address}/{number}"))
        except Exception:
            return None

    def answer_to(self, request: urllib.request.Request) -> Answer:
        """urllib raises an answer that is not 2xx; its text is read from the error."""
        try:
            with self.opener.open(request, timeout=self.timeout) as response:
                return Answer(response.status, read_text(response))
        except urllib.error.HTTPError as error:
            return Answer(error.code, read_text(error))


class NoRedirect(urllib.request.HTTPRedirectHandler):
    """Follows no redirect: the script asks nothing but the session's address."""

    def redirect_request(self, *arguments, **named) -> None:
        return None


def is_readable(session: dict) -> bool:
    """In a state the script knows, with a name that is text when it has one."""
    name = session.get("name", "")
    return session["state"] in ("live", "dead", "ended") and isinstance(name, str)


def title_for(session: dict, number: str) -> str:
    """What the record says: handed off, or the name, or the number alone."""
    name = CANNOT_BE_SHOWN.sub("", session.get("name", ""))
    if session["state"] == "ended":
        title = f"{number} handed off"
    elif name.strip() == "":
        title = f"session {number}"
    else:
        title = f"{number} {name}"
    return title[:TITLE_LENGTH]


def read_text(response) -> str:
    return response.read().decode("utf-8", errors="replace")


def seconds_from(variable: str, default: float) -> float:
    """The seconds a test sets, a number above 0 held to the most, or the default."""
    with contextlib.suppress(KeyError, ValueError):
        seconds = float(os.environ[variable])
        if math.isfinite(seconds) and seconds > 0:
            return min(seconds, MOST_SECONDS)
    return default


class Terminal:
    """The device of the tab that the Claude Code this script runs under has."""

    def __init__(self, device: str) -> None:
        self.device = device

    @classmethod
    def of_this_process(cls) -> Terminal:
        """Up from this process to its parents, until a tab's terminal or a Claude Code is met."""
        ps_timeout = seconds_from(PS_TIMEOUT_VARIABLE, DEFAULT_PS_TIMEOUT_SECONDS)
        process_id = os.getpid()
        for _ in range(MOST_PROCESSES):
            process = Process.asked_of_ps(process_id, ps_timeout)
            if process is None:
                break
            if process.has_tab():
                return cls(f"{DEVICE_FOLDER}/{process.terminal}")
            if process.name == CLAUDE_CODE or process.parent in FIRST_PROCESSES:
                break
            process_id = process.parent
        raise Stop(NO_TERMINAL_LINE)

    def write_title(self, title: str) -> None:
        """Writes once, and never waits on the terminal: bytes written in part count as not written."""
        sequence = TITLE_START + title.encode("utf-8") + TITLE_END
        if self.written(sequence) != len(sequence):
            raise Stop(f"The terminal {self.device} could not be written: the tab's title is not set.")

    def written(self, sequence: bytes) -> int:
        """The bytes written: 0 when the device cannot be opened, or is full.

        It is opened without blocking and without being taken as this
        process's own terminal.
        """
        try:
            device = os.open(self.device, os.O_WRONLY | os.O_NONBLOCK | os.O_NOCTTY)
        except OSError:
            return 0
        try:
            return written_whole_or_ended(device, sequence)
        finally:
            os.close(device)


def written_whole_or_ended(device: int, sequence: bytes) -> int:
    """After a title written in part, the BEL alone ends it, so that what comes next is not taken into it."""
    written = write_once(device, sequence)
    if 0 < written < len(sequence):
        write_once(device, TITLE_END)
    return written


def write_once(device: int, data: bytes) -> int:
    try:
        return os.write(device, data)
    except OSError:
        return 0


class Process:
    """A process as ps names it: its parent, its terminal and its name."""

    def __init__(self, parent: int, terminal: str, name: str) -> None:
        self.parent = parent
        self.terminal = terminal
        self.name = name

    @classmethod
    def asked_of_ps(cls, process_id: int, timeout: float) -> Optional[Process]:
        """None when ps fails, is not there, takes too long or writes nothing that fits."""
        try:
            answer = subprocess.run(
                ["ps", "-o", "ppid=,tty=,comm=", "-p", str(process_id)],
                capture_output=True,
                encoding="utf-8",
                errors="replace",
                timeout=timeout,
                check=True,
            )
        except (OSError, subprocess.SubprocessError):
            return None
        match = PS_LINE.fullmatch(answer.stdout)
        if match is None:
            return None
        return cls(int(match["parent"]), match["terminal"], match["name"])

    def has_tab(self) -> bool:
        """On WSL a process high up has the system's console, hvc0, which is no tab."""
        return TAB_TERMINAL.fullmatch(self.terminal) is not None


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
