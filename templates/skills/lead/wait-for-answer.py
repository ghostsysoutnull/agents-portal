#!/usr/bin/env python3
"""The waiting command of the Agents Portal.

It waits for the answer to a question this session gave the portal with the tool
`ask`, and prints it once the question is no longer open. The /lead skill runs it in
the background, from the top of the repository:

    python3 .claude/skills/lead/wait-for-answer.py 4

Python 3.9 or newer, with its own library alone. Each time it asks, the portal
records that the session that asked is alive. It asks nothing but the waiting
address of that one question, whatever it is given.

docs/design/telegram-questions.md, "The answer wakes the session that asked
(AP-116)", has the rules.
"""

from __future__ import annotations

import contextlib
import json
import math
import os
import re
import signal
import sys
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Optional

MCP_FILE_NAME = ".mcp.json"
MCP_SERVER_NAME = "agents-portal"
MCP_URL = re.compile(r"^(?P<address>.+)/mcp/(?P<project>[^/]+)$")
QUESTION_NUMBER = r"[1-9][0-9]*"
FOLDERS_BETWEEN_TOP_AND_SCRIPT = 3

RETRY_VARIABLE = "WAIT_SCRIPT_RETRY_SECONDS"
DEFAULT_RETRY_SECONDS = 5.0
TIMEOUT_VARIABLE = "WAIT_SCRIPT_TIMEOUT_SECONDS"
DEFAULT_TIMEOUT_SECONDS = 25 * 60.0

FIRST_WORDS_LENGTH = 60
REFUSED_TEXT_LENGTH = 200

ENDED = 0
REFUSED = 1
BAD_ARGUMENT = 2

BAD_ARGUMENT_LINE = "Give the question's number, a whole number from 1, and nothing else."
BAD_REGISTRATION_LINE = (
    f"{MCP_FILE_NAME} at the top of the repository has no url of the server "
    f"{MCP_SERVER_NAME} that ends in /mcp/{{project}}."
)

PLACES = {"telegram": "on Telegram", "terminal": "at the terminal", "page": "on the page"}
CLOSINGS = {
    "asked-again": "session {session} asked again",
    "handed-off": "session {session} handed off",
    "found-dead": "session {session} was found dead",
}


class Stop(Exception):
    """Ends the script with one line, and the status it ends with."""

    def __init__(self, line: str, status: int) -> None:
        super().__init__(line)
        self.line = line
        self.status = status


def main(arguments: list[str]) -> int:
    signal.signal(signal.SIGINT, signal.SIG_DFL)
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    try:
        number = number_of(arguments)
        registration = Registration.from_mcp_file(top_of_repository())
        question = Portal(registration).wait_until_not_open(number)
    except Stop as stop:
        print(stop.line, file=sys.stderr)
        return stop.status
    print(text_of(question, number))
    return ENDED


def number_of(arguments: list[str]) -> str:
    """The number as given: a number too long for Python's int is still one the portal can refuse."""
    if len(arguments) != 1 or re.fullmatch(QUESTION_NUMBER, arguments[0], re.ASCII) is None:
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
        except (OSError, ValueError, KeyError, TypeError):
            match = None
        if match is None:
            raise Stop(BAD_REGISTRATION_LINE, REFUSED)
        return cls(match["address"] + "/api", match["project"])


class Answer:
    def __init__(self, status: int, text: str) -> None:
        self.status = status
        self.text = text

    def question(self) -> Optional[dict]:
        """The question the answer holds, or None when it holds none the script can read."""
        with contextlib.suppress(ValueError, KeyError, TypeError):
            question = json.loads(self.text)["question"]
            if is_readable(question):
                return question
        return None

    def refusal(self) -> str:
        """The portal's line, from {"refusal": ...}, else the status and the text's start."""
        with contextlib.suppress(ValueError, KeyError, TypeError):
            refusal = json.loads(self.text)["refusal"]
            if isinstance(refusal, str):
                return refusal
        return " ".join(f"{self.status} {self.text[:REFUSED_TEXT_LENGTH]}".split())


class Portal:
    """The portal's waiting address. The calls go straight to it, whatever proxy is set."""

    def __init__(self, registration: Registration) -> None:
        self.questions_address = f"{registration.api}/projects/{registration.project}/questions"
        self.opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
        self.timeout = seconds_from(TIMEOUT_VARIABLE, DEFAULT_TIMEOUT_SECONDS)
        self.retry = seconds_from(RETRY_VARIABLE, DEFAULT_RETRY_SECONDS)

    def wait_until_not_open(self, number: str) -> dict:
        """Asks again at once while the question is open, and after the retry while the portal is not reached."""
        while True:
            question = self.wait(number)
            if question is None:
                time.sleep(self.retry)
            elif question["state"] != "open":
                return question

    def wait(self, number: str) -> Optional[dict]:
        """The question as the portal answered it, or None when the portal was not reached."""
        answer = self.call(number)
        if answer is None:
            return None
        if 400 <= answer.status < 500:
            raise Stop(f"The portal refused: {answer.refusal()}", REFUSED)
        if 200 <= answer.status < 300:
            return answer.question()
        return None

    def request_for(self, number: str) -> urllib.request.Request:
        return urllib.request.Request(
            f"{self.questions_address}/{number}/wait",
            data=b"{}",
            headers={"content-type": "application/json"},
            method="POST",
        )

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
        """Whatever fails, a url urllib cannot read included, counts as not reached, and prints nothing."""
        try:
            return self.answer_to(self.request_for(number))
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
    """Follows no redirect: the script asks nothing but the waiting address."""

    def redirect_request(self, *arguments, **named) -> None:
        return None


def is_readable(question: dict) -> bool:
    """Open, or with all that text_of needs to say how it was answered or closed."""
    if question["state"] == "open":
        return True
    with contextlib.suppress(KeyError, TypeError, AttributeError, ValueError):
        text_of(question, "")
        return True
    return False


def read_text(response) -> str:
    return response.read().decode("utf-8", errors="replace")


def seconds_from(variable: str, default: float) -> float:
    """The seconds a test sets, a number above 0, or the default."""
    with contextlib.suppress(KeyError, ValueError):
        seconds = float(os.environ[variable])
        if math.isfinite(seconds) and seconds > 0:
            return seconds
    return default


def text_of(question: dict, number: str) -> str:
    """For an answer, a line and the answer whole on the lines after it; else one line.

    A place it does not know is written as the word itself, so that a new one never
    makes an answer unreadable.
    """
    opening = f'Question {number}, "{first_words(question["text"])}", was'
    if question["state"] == "answered":
        where = question["where"]
        return f'{opening} answered {PLACES.get(where, where)}:\n{question["answer"]}'
    closing = CLOSINGS[question["closedBecause"]].format(session=question["session"])
    return f"{opening} closed when {closing}."


def first_words(text: str) -> str:
    """The first line with a character that is not white space, cut for the eye."""
    lines = (line.removesuffix("\r") for line in text.split("\n"))
    first = next((line for line in lines if line.strip() != ""), "")
    if len(first) <= FIRST_WORDS_LENGTH:
        return first
    return first[:FIRST_WORDS_LENGTH] + "…"


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
