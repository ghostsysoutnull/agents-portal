#!/usr/bin/env python3
"""The repository script of the Agents Portal.

It tells the portal where the branches of this clone stand, each time one moves.
Git's hook reference-transaction runs it. Python 3.9 or newer, and git 2.28 or newer.

    install    puts the hook into the clone and sends every commit a branch has
    uninstall  takes the hook out again
    note       the hook's command: notes where the branches stand
    send       sends what was noted, oldest first

docs/design/commits-and-pushes.md, "The repository script and its hook",
has the rules.
"""

from __future__ import annotations

import contextlib
import fcntl
import http.client
import json
import math
import os
import re
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Iterator, Optional

HOOK_NAME = "reference-transaction"
HOOK_MARK = "# agents-portal repository hook"
SCRIPT_COPY_NAME = "agents-portal-repository.py"
STATES_FOLDER_NAME = "agents-portal-states"
REGISTRATION_FILE_NAME = "registration.json"
LAST_ERROR_FILE_NAME = "last-error"
SEND_LOCK_FILE_NAME = "lock"
NOTE_LOCK_FILE_NAME = "note-lock"
MOVES_FILE_PREFIX = "moves-"
NOTING_FILE_PREFIX = "noting-"
MCP_FILE_NAME = ".mcp.json"
MCP_SERVER_NAME = "agents-portal"

OLDEST_GIT = (2, 28)
COMMAND_WAIT_SECONDS = 30
NOTE_LOCK_WAIT_SECONDS = 2
COMMAND_POLL_SECONDS = 0.05
DEFAULT_TIMEOUT_SECONDS = 60
TIMEOUT_VARIABLE = "PORTAL_SCRIPT_TIMEOUT"
DEFAULT_WAITS_SECONDS = (2.0, 5.0, 15.0)
WAITS_VARIABLE = "PORTAL_SCRIPT_WAITS"
NO_FURTHER_TRY: tuple[float, ...] = ()
INSTALL_WAIT_SECONDS = sum(DEFAULT_WAITS_SECONDS)
NOTED_TIME_DIGITS = 20
NOTED_STATE_GLOB = "[0-9]" * NOTED_TIME_DIGITS + "-[0-9]*.json"
MOVED_NAMES = ("refs/heads/", "refs/remotes/")
POINTER_MARK = "ref:"
OLD_FORM_BRANCHES = "branches"
NAMELESS_AUTHOR = "(no name)"
NOT_ANSWERED_LINE = "Installed. The portal did not answer: the commits are sent when a branch next moves."
ANSWERED = 200
COMMIT_MISSING = 409
EXECUTABLE_MODE = 0o755

NOTED_STATE_NAME = re.compile(r"^\d{20}-\d+\.json$")
MCP_URL = re.compile(r"^(?P<address>.+)/mcp/(?P<project>[^/]+)$")
GIT_VERSION = re.compile(r"(\d+)\.(\d+)")
FIELDS_OF_A_COMMIT = 5

# The four forms of an address on GitHub. Its user may hold a password or a
# token, so nothing of it but the owner and the repository leaves the clone.
# Each letter plain, small or capital: a pattern of str that ignores case would
# also take letters such as a dotless "ı" for an "i".
GITHUB_HOST = r"[Gg][Ii][Tt][Hh][Uu][Bb]\.[Cc][Oo][Mm]"
GITHUB_PATH = r"(?P<owner>[A-Za-z0-9._-]+)/(?P<repo>[A-Za-z0-9._-]+)/?"
GITHUB_USER = r"[^/@?#\s]+"
GITHUB_USER_BEFORE_COLON = r"[^/@?#\s:]+"
GITHUB_ADDRESSES = (
    re.compile(rf"https?://(?:{GITHUB_USER}@)?{GITHUB_HOST}/{GITHUB_PATH}"),
    re.compile(rf"ssh://(?:{GITHUB_USER}@)?{GITHUB_HOST}(?::[0-9]+)?/{GITHUB_PATH}"),
    re.compile(rf"git://{GITHUB_HOST}/{GITHUB_PATH}"),
    re.compile(rf"(?:{GITHUB_USER_BEFORE_COLON}@)?{GITHUB_HOST}:{GITHUB_PATH}"),
)
GITHUB_WEB = "https://github.com/"
NAMES_GITHUB_HAS_NOT = ("", ".", "..")

# The hook. While the file of moves of git's command is open, a run adds its
# moves there with the shell's builtins alone, so that a push of many branches
# starts Python once. Git makes a move before it runs the hook for it.
HOOK_TEXT = f"""#!/bin/sh
{HOOK_MARK}
# Written by the repository script of the Agents Portal: "python3 {SCRIPT_COPY_NAME} uninstall"
# takes it out. It always exits 0 and writes nothing, so git's command is never touched.
exec >/dev/null 2>&1
[ "$1" = committed ] || exit 0
moves=
while read -r old new name; do
	case "$name" in
	refs/heads/* | refs/remotes/*) moves="$moves$old $new $name
" ;;
	esac
done
[ -n "$moves" ] || exit 0
states="${{0%/*}}/../{STATES_FOLDER_NAME}"
moves_file="$states/{MOVES_FILE_PREFIX}$PPID"

# Open: no state is being noted, and its first line names the newest noted state.
# Looked at in this order, a note that read the branches before this move is
# either still marked or has already written its newer state.
is_open() {{
	for noting in "$states"/{NOTING_FILE_PREFIX}*; do
		[ -e "$noting" ] && return 1
	done
	[ -f "$moves_file" ] && read -r first <"$moves_file" || return 1
	newest=
	for noted in "$states"/{NOTED_STATE_GLOB}; do
		[ -e "$noted" ] && newest="${{noted##*/}}"
	done
	[ -n "$newest" ] && [ "$first" = "$newest" ]
}}

if is_open && printf '%s' "$moves" >>"$moves_file"; then
	exit 0
fi
python3 "${{0%/*}}/{SCRIPT_COPY_NAME}" note "$PPID" </dev/null
exit 0
"""


class Refusal(Exception):
    """A reason not to install, as the one line the human reads."""


class GitFailed(Exception):
    pass


class NotAnswered(Exception):
    """The portal gave no answer: every noted state is removed, and send ends."""


class NotReached(NotAnswered):
    """The call did not reach the portal, or broke before the whole answer came: send tries again."""


class TookTooLong(NotAnswered):
    """The call took longer than the limit: it is not tried again, so a hanging portal costs one limit."""


class PortalRefused(Exception):
    """The portal answered, with anything but 200."""


class Answer:
    def __init__(self, status: int, text: str) -> None:
        self.status = status
        self.text = text

    def refusal(self) -> str:
        """The portal's line, from {"refusal": ...}, or the text as it came."""
        with contextlib.suppress(ValueError, KeyError, TypeError):
            return str(json.loads(self.text)["refusal"])
        return " ".join(self.text.split())


# --- Git -------------------------------------------------------------------


class Git:
    """Runs git where this script runs, and reads what it says as UTF-8."""

    def run(self, *arguments: str, input_text: str = "") -> str:
        completed = subprocess.run(
            ["git", *arguments],
            input=input_text,
            capture_output=True,
            encoding="utf-8",
            errors="replace",
        )
        if completed.returncode != 0:
            raise GitFailed(f"git {arguments[0]} failed: {completed.stderr.strip()}")
        return completed.stdout

    def answers(self, *arguments: str) -> Optional[str]:
        """What git says, or None when it fails."""
        try:
            return self.run(*arguments).strip()
        except (GitFailed, OSError):
            return None

    def folder(self, *arguments: str) -> Path:
        """A folder git names, as a whole path: git gives some relative to here."""
        return Path(os.path.abspath(self.run("rev-parse", *arguments).strip()))

    def is_shallow(self) -> bool:
        return self.answers("rev-parse", "--is-shallow-repository") == "true"

    def version(self) -> str:
        return self.run("--version").strip()

    def config(self, name: str) -> Optional[str]:
        return self.answers("config", "--get", name)

    def checked_out(self) -> Optional[str]:
        """The full name of the branch checked out where git runs, or None with HEAD detached."""
        return self.answers("symbolic-ref", "-q", "HEAD")

    def branches(self, tips: dict[str, str], head: Optional[str]) -> list[dict]:
        """The branches of these tips in the order a state lists them, split by the remotes git has now."""
        names = sorted(tips, key=lambda name: (name != head, name))
        remotes = self.remotes()
        branches = [branch_of(name, tips[name], remotes) for name in names]
        return [branch for branch in branches if branch is not None]

    def branch_tips(self) -> dict[str, str]:
        """The tip of each branch by its full name, leaving out pointers to another name."""
        lines = self.run(
            "for-each-ref",
            "--format=%(refname)%00%(objectname)%00%(symref)",
            "refs/heads/",
            "refs/remotes/",
        ).splitlines()
        fields = [line.split("\0") for line in lines]
        return {name: tip for name, tip, pointer in fields if pointer == ""}

    def remotes(self) -> list[str]:
        return self.run("remote").split()

    def github_remotes(self) -> list[dict]:
        """Each remote whose address is on GitHub, in the order of their names, with its web address."""
        remotes = []
        for name in sorted(self.remotes()):
            address = self.remote_address(name)
            web = None if address is None else github_web_of(address)
            if web is not None:
                remotes.append({"name": name, "web": web})
        return remotes

    def remote_address(self, name: str) -> Optional[str]:
        """The address as git prints it, without the line break at its end, or None when git fails."""
        try:
            return self.run("remote", "get-url", name).removesuffix("\n")
        except GitFailed:
            return None

    def commits_reached(self, tips: list[str], left_out: list[str]) -> list[dict]:
        """The commits reached from tips and from none of left_out, a parent before its children."""
        if not tips:
            return []
        revisions = tips + [f"^{tip}" for tip in self.commits_held(left_out)]
        output = self.run(
            "log",
            "--stdin",
            "-z",
            "--no-show-signature",
            "--topo-order",
            "--reverse",
            "--format=%H%x00%P%x00%an%x00%cI%x00%B",
            input_text="\n".join(revisions) + "\n",
        )
        return commits_of(output)

    def commits_held(self, ids: list[str]) -> list[str]:
        """Those of ids that the clone has as commits."""
        if not ids:
            return []
        output = self.run(
            "cat-file",
            "--batch-check=%(objectname) %(objecttype)",
            input_text="\n".join(ids) + "\n",
        )
        return [line.split()[0] for line in output.splitlines() if line.endswith(" commit")]


def branch_of(full_name: str, tip: str, remotes: list[str]) -> Optional[dict]:
    if full_name.startswith("refs/heads/"):
        return {"name": full_name[len("refs/heads/") :], "tip": tip}
    remote_and_name = full_name[len("refs/remotes/") :]
    remote = remote_of(remote_and_name, remotes)
    if remote is None:
        return None
    return {"name": remote_and_name[len(remote) + 1 :], "remote": remote, "tip": tip}


def remote_of(remote_and_name: str, remotes: list[str]) -> Optional[str]:
    """The longest remote the name starts with, followed by /; else what comes before the first /."""
    named = [remote for remote in remotes if remote_and_name.startswith(remote + "/")]
    if named:
        return max(named, key=len)
    if "/" in remote_and_name:
        return remote_and_name.split("/", 1)[0]
    return None


def github_web_of(address: str) -> Optional[str]:
    """The web address of a remote whose address is on GitHub, else None."""
    for form in GITHUB_ADDRESSES:
        found = form.fullmatch(address)
        if found is not None:
            return web_of(found["owner"], found["repo"].removesuffix(".git"))
    return None


def web_of(owner: str, repository: str) -> Optional[str]:
    """None for a name GitHub has not: a link with it would lead elsewhere."""
    if owner in NAMES_GITHUB_HAS_NOT or repository in NAMES_GITHUB_HAS_NOT:
        return None
    return f"{GITHUB_WEB}{owner}/{repository}"


def commits_of(log_output: str) -> list[dict]:
    """The commits of git log -z, five fields each, as a state sends them."""
    fields = log_output.split("\0")
    whole = len(fields) - len(fields) % FIELDS_OF_A_COMMIT
    commits = []
    for start in range(0, whole, FIELDS_OF_A_COMMIT):
        commit_id, parents, author, at, message = fields[start : start + FIELDS_OF_A_COMMIT]
        commits.append(
            {
                "id": commit_id.strip(),
                "parents": parents.split(),
                "message": message,
                "author": author or NAMELESS_AUTHOR,
                "at": at,
            }
        )
    return commits


# --- The clone and its folders ---------------------------------------------


class Clone:
    """The clone this script runs in, and the folders it keeps in the common git folder."""

    def __init__(self, git: Git) -> None:
        self.git = git
        common = git.folder("--git-common-dir")
        self.hooks = common / "hooks"
        self.states = StatesFolder(common / STATES_FOLDER_NAME)

    @classmethod
    def here(cls, git: Git) -> Clone:
        if git.answers("rev-parse", "--is-inside-work-tree") != "true":
            raise Refusal("Refused: this folder is not inside the working tree of a git clone.")
        return cls(git)

    def top(self) -> Path:
        return self.git.folder("--show-toplevel")

    def hook(self) -> Path:
        return self.hooks / HOOK_NAME

    def script_copy(self) -> Path:
        return self.hooks / SCRIPT_COPY_NAME

    def refuse_a_hook_of_its_own(self) -> None:
        hook = self.hook()
        if hook.exists() and not is_our_hook(hook):
            raise Refusal(
                f"Refused: the hooks folder has a {HOOK_NAME} hook of its own, and it is left as it is."
            )


def is_our_hook(hook: Path) -> bool:
    lines = hook.read_text(encoding="utf-8", errors="replace").splitlines()
    return len(lines) > 1 and lines[1] == HOOK_MARK


class StatesFolder:
    """The noted states that wait to be sent, the registration and the last error."""

    def __init__(self, folder: Path) -> None:
        self.folder = folder

    def exists(self) -> bool:
        return self.folder.is_dir()

    def make(self) -> None:
        self.folder.mkdir(parents=True, exist_ok=True)

    def remove(self) -> None:
        shutil.rmtree(self.folder, ignore_errors=True)

    def has_registration(self) -> bool:
        return (self.folder / REGISTRATION_FILE_NAME).is_file()

    def registration(self) -> Registration:
        data = json.loads((self.folder / REGISTRATION_FILE_NAME).read_text(encoding="utf-8"))
        return Registration(data["api"], data["project"])

    def write_registration(self, registration: Registration) -> None:
        text = json.dumps({"project": registration.project, "api": registration.api})
        self.write_whole(REGISTRATION_FILE_NAME, text + "\n")

    def write_whole(self, name: str, text: str) -> None:
        """Written under another name first, so that no reader ever finds half a file.

        The other name starts with a dot, so the hook never takes it for a noted state.
        """
        written = self.folder / f".{name}.part"
        written.write_text(text, encoding="utf-8")
        os.replace(written, self.folder / name)

    @contextlib.contextmanager
    def locked(self, lock_name: str) -> Iterator[None]:
        with open(self.folder / lock_name, "a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            try:
                yield
            finally:
                fcntl.flock(lock, fcntl.LOCK_UN)

    @contextlib.contextmanager
    def locked_at_most(self, lock_name: str, seconds: float) -> Iterator[None]:
        """Goes on without the lock once the time is up, so a stopped holder never holds up git."""
        with open(self.folder / lock_name, "a") as lock:
            held = take_lock_within(lock, seconds)
            try:
                yield
            finally:
                if held:
                    fcntl.flock(lock, fcntl.LOCK_UN)

    def newest_noted_time(self) -> int:
        """The time in the name of the newest noted state, or 0 with none."""
        noted = self.noted_states()
        return int(noted[-1].name[:NOTED_TIME_DIGITS]) if noted else 0

    def write_noted_state(self, name: str, state: dict) -> None:
        self.write_whole(name, json.dumps(state))

    def noted_states(self) -> list[Path]:
        """Oldest first."""
        names = sorted(path.name for path in self.folder.iterdir() if NOTED_STATE_NAME.match(path.name))
        return [self.folder / name for name in names]

    @contextlib.contextmanager
    def noting(self) -> Iterator[None]:
        """Marks that a state is being noted, which closes every file of moves while it lasts."""
        mark = self.folder / f"{NOTING_FILE_PREFIX}{os.getpid()}"
        mark.touch()
        try:
            yield
        finally:
            remove_file(mark)

    def open_moves(self, command: int, noted_name: str) -> None:
        """The file of moves of git's command, with no move yet: its first line names the noted state."""
        self.write_whole(f"{MOVES_FILE_PREFIX}{command}", noted_name + "\n")

    def take_moves(self, command: Optional[int], noted_name: str) -> list[str]:
        """The lines of moves the hook added for this noted state, in their order; the file is removed."""
        if command is None:
            return []
        path = self.folder / f"{MOVES_FILE_PREFIX}{command}"
        try:
            text = path.read_text(encoding="utf-8", errors="replace")
        except FileNotFoundError:
            return []
        lines = whole_lines(text)
        if not lines or lines[0] != noted_name:
            return []
        remove_file(path)
        return lines[1:]

    def remove_leftovers(self) -> None:
        """The files of moves that name no noted state, and the marks of a noting whose process has ended."""
        self.remove_moves_left_behind()
        self.remove_marks_of_ended_noting()

    def remove_moves_left_behind(self) -> None:
        """The files are listed before the noted states: note writes a state before its file of moves."""
        moves_files = list(self.folder.glob(f"{MOVES_FILE_PREFIX}*"))
        noted = {path.name for path in self.noted_states()}
        for path in moves_files:
            with contextlib.suppress(OSError):
                if first_line(path) not in noted:
                    remove_file(path)

    def remove_marks_of_ended_noting(self) -> None:
        for path in self.folder.glob(f"{NOTING_FILE_PREFIX}*"):
            process_id = path.name.removeprefix(NOTING_FILE_PREFIX)
            with contextlib.suppress(OSError):
                if not (process_id.isdigit() and is_running(int(process_id))):
                    remove_file(path)

    def write_last_error(self, what: str) -> None:
        now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        (self.folder / LAST_ERROR_FILE_NAME).write_text(f"{now} {one_line(what)}\n", encoding="utf-8")

    def last_error(self) -> Optional[str]:
        path = self.folder / LAST_ERROR_FILE_NAME
        if not path.is_file():
            return None
        return path.read_text(encoding="utf-8").strip()

    def clear_last_error(self) -> None:
        (self.folder / LAST_ERROR_FILE_NAME).unlink(missing_ok=True)


def take_lock_within(lock, seconds: float) -> bool:
    """Whether the lock was taken before the time was up."""
    deadline = time.monotonic() + seconds
    while True:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return True
        except BlockingIOError:
            if time.monotonic() >= deadline:
                return False
            time.sleep(COMMAND_POLL_SECONDS)


def noted_state_name(noted_at_ns: int) -> str:
    return f"{noted_at_ns:0{NOTED_TIME_DIGITS}d}-{os.getpid()}.json"


def whole_lines(text: str) -> list[str]:
    """The lines that end with a line break: a hook may still be writing the last one."""
    return text.split("\n")[:-1]


def first_line(path: Path) -> str:
    lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    return lines[0] if lines else ""


def one_line(text: str) -> str:
    return " ".join(text.split())


def read_noted_state(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def remove_file(path: Path) -> None:
    path.unlink(missing_ok=True)


# --- The portal ------------------------------------------------------------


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
            raise Refusal(
                f"Refused: {MCP_FILE_NAME} at the top of the working tree has no url of the server "
                f"{MCP_SERVER_NAME} under mcpServers that ends in /mcp/{{project}}."
            )
        return cls(match["address"] + "/api", match["project"])


class Portal:
    """The portal's REST API. The calls go straight to it, whatever proxy is set."""

    def __init__(self, registration: Registration) -> None:
        self.project_address = f"{registration.api}/projects/{registration.project}"
        self.opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        self.timeout = timeout_seconds()

    def get(self, path: str) -> Answer:
        return self.call(urllib.request.Request(self.project_address + path))

    def post(self, path: str, body: dict) -> Answer:
        request = urllib.request.Request(
            self.project_address + path,
            data=json.dumps(body).encode("utf-8"),
            headers={"content-type": "application/json"},
            method="POST",
        )
        return self.call(request)

    def call(self, request: urllib.request.Request) -> Answer:
        """A call that takes more than the limit in all counts as not answered.

        urllib's own timeout is for each wait for data, so the call runs in a
        thread of its own that is given up on once the limit is past.
        """
        outcome: list = []
        caller = threading.Thread(target=lambda: outcome.append(self.attempt(request)), daemon=True)
        caller.start()
        caller.join(self.timeout)
        if not outcome:
            raise self.took_too_long(request)
        if isinstance(outcome[0], Exception):
            raise outcome[0]
        return outcome[0]

    def attempt(self, request: urllib.request.Request):
        """The answer, or the exception as a value, for call to raise in its own thread.

        Whatever fails here must reach call: a thread that dies with no outcome reads as too long.
        """
        try:
            return self.answer_to(request)
        except (OSError, http.client.HTTPException) as error:
            if is_timeout(error):
                return self.took_too_long(request)
            return NotReached(f"The portal at {request.full_url} did not answer: {error}")
        except Exception as error:
            return error

    def answer_to(self, request: urllib.request.Request) -> Answer:
        """urllib raises an answer that is not 2xx; its text is read from the error."""
        try:
            with self.opener.open(request, timeout=self.timeout) as response:
                return Answer(response.status, read_text(response))
        except urllib.error.HTTPError as error:
            return Answer(error.code, read_text(error))

    def took_too_long(self, request: urllib.request.Request) -> TookTooLong:
        return TookTooLong(
            f"The portal at {request.full_url} did not answer within {self.timeout:g} seconds."
        )


def read_text(response) -> str:
    return response.read().decode("utf-8", errors="replace")


def is_timeout(error: Exception) -> bool:
    """urllib wraps a timeout while connecting in a URLError, and raises one while reading as it is."""
    return isinstance(getattr(error, "reason", error), socket.timeout)


def timeout_seconds() -> float:
    with contextlib.suppress(KeyError, ValueError):
        return float(os.environ[TIMEOUT_VARIABLE])
    return DEFAULT_TIMEOUT_SECONDS


def waits_seconds() -> tuple[float, ...]:
    """The waits before each further try: those a test sets, or the design's when they cannot be read."""
    text = os.environ.get(WAITS_VARIABLE)
    if text is None:
        return DEFAULT_WAITS_SECONDS
    if text == "":
        return NO_FURTHER_TRY
    with contextlib.suppress(ValueError):
        return tuple(wait_of(part) for part in text.split(","))
    return DEFAULT_WAITS_SECONDS


def wait_of(text: str) -> float:
    seconds = float(text)
    if not math.isfinite(seconds) or seconds < 0:
        raise ValueError(f"{text!r} is no wait in seconds")
    return seconds


# --- note --------------------------------------------------------------------


def note(arguments: list[str]) -> None:
    """The hook's command. Whatever happens, it writes nothing and git goes on."""
    with contextlib.suppress(Exception):
        clone = Clone(Git())
        if not clone.states.has_registration() or clone.git.is_shallow():
            return
        note_state(clone, command_of(arguments))
        start_send()


def command_of(arguments: list[str]) -> Optional[int]:
    if arguments and arguments[0].isdigit():
        return int(arguments[0])
    return None


def note_state(clone: Clone, command: Optional[int]) -> None:
    """The time and the branches are read under one lock, so the names keep their order.

    A name never sorts before one already noted, also when the clock steps back.
    Without its file of moves, the command's next move starts note again, as before the file.
    """
    states = clone.states
    with states.locked_at_most(NOTE_LOCK_FILE_NAME, NOTE_LOCK_WAIT_SECONDS), states.noting():
        name = noted_state_name(max(time.time_ns(), states.newest_noted_time() + 1))
        states.write_noted_state(name, noted_state(clone.git, command))
    if command is not None:
        with contextlib.suppress(OSError):
            states.open_moves(command, name)


def noted_state(git: Git, command: Optional[int]) -> dict:
    state: dict = {"tips": git.branch_tips()}
    head = git.checked_out()
    if head is not None:
        state["head"] = head
    if command is not None:
        state["command"] = command
    return state


def start_send() -> None:
    """send lives on apart from git's command, with no input and no output."""
    subprocess.Popen(
        [sys.executable, os.path.abspath(__file__), "send"],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
    )


# --- send --------------------------------------------------------------------


def send() -> None:
    """One send works at a time; a second waits for the lock, also while the first waits to try again."""
    with contextlib.suppress(Exception):
        clone = Clone(Git())
        if clone.states.has_registration():
            with clone.states.locked(SEND_LOCK_FILE_NAME):
                send_noted_states(clone, waits_seconds())


def send_noted_states(clone: Clone, waits: tuple[float, ...]) -> bool:
    """Oldest first, until none is left. False when the portal did not answer."""
    try:
        return send_until_none_left(clone, waits)
    finally:
        clone.states.remove_leftovers()


def send_until_none_left(clone: Clone, waits: tuple[float, ...]) -> bool:
    states = clone.states
    while True:
        noted = states.noted_states()
        if not noted:
            return True
        try:
            send_oldest(clone, noted[0], waits)
        except NotAnswered as error:
            states.write_last_error(str(error))
            for path in states.noted_states():
                remove_file(path)
            return False


def send_oldest(clone: Clone, oldest: Path, waits: tuple[float, ...]) -> None:
    """Sends the last noted state of the oldest one's command, and removes those it stands for.

    Not answered, the state is left for send_noted_states to remove with every other.
    """
    last = oldest
    try:
        last = last_of_its_command(clone.states, oldest)
        send_trying_again(clone, branches_to_send(clone, last), waits)
    except NotAnswered:
        raise
    except PortalRefused as refused:
        clone.states.write_last_error(str(refused))
    except Exception as error:
        clone.states.write_last_error(f"A noted state could not be sent: {error}")
    remove_file(last)


def send_trying_again(clone: Clone, branches: list[dict], waits: tuple[float, ...]) -> None:
    """One try, and one more after each wait while a call does not reach the portal.

    The count is for the state over all its calls; an answered call does not start it anew.
    """
    for wait in waits:
        try:
            send_state(clone, branches)
            return
        except NotReached as error:
            clone.states.write_last_error(str(error))
            time.sleep(wait)
    send_state(clone, branches)


def last_of_its_command(states: StatesFolder, oldest: Path) -> Path:
    """The noted states of one command of git give one state: the last of them."""
    command = read_noted_state(oldest).get("command")
    if command is None:
        return oldest
    wait_for_end(command)
    run = [oldest]
    for path in states.noted_states()[1:]:
        if read_noted_state(path).get("command") != command:
            break
        run.append(path)
    for path in run[:-1]:
        remove_file(path)
    return run[-1]


def branches_to_send(clone: Clone, noted: Path) -> list[dict]:
    """The noted state's branches once its command's moves are made; an older copy of the script wrote them whole."""
    state = read_noted_state(noted)
    if OLD_FORM_BRANCHES in state:
        return state[OLD_FORM_BRANCHES]
    moves = clone.states.take_moves(state.get("command"), noted.name)
    return clone.git.branches(tips_after(state["tips"], moves), state.get("head"))


def tips_after(tips: dict[str, str], moves: list[str]) -> dict[str, str]:
    """The tips once the moves are made, in their order. A line that is no move is left out."""
    moved = dict(tips)
    for line in moves:
        move = move_of(line)
        if move is None:
            continue
        new, name = move
        if is_removal(new):
            moved.pop(name, None)
        else:
            moved[name] = new
    return moved


def move_of(line: str) -> Optional[tuple[str, str]]:
    """The new id and the full name of a move as git gave it, or None for a line that is no move of a branch."""
    parts = line.split(" ")
    if len(parts) != 3 or "" in parts or not parts[2].startswith(MOVED_NAMES):
        return None
    return parts[1], parts[2]


def is_removal(new: str) -> bool:
    """A branch deleted has a new id of zeros; one turned into a pointer to another name, ref:."""
    return new.startswith(POINTER_MARK) or new.strip("0") == ""


def wait_for_end(process_id: int) -> None:
    deadline = time.monotonic() + COMMAND_WAIT_SECONDS
    while is_running(process_id) and time.monotonic() < deadline:
        time.sleep(COMMAND_POLL_SECONDS)


def is_running(process_id: int) -> bool:
    try:
        os.kill(process_id, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    return True


def send_state(clone: Clone, branches: list[dict]) -> None:
    """Steps 3 to 8, to the address the registration has now: install may have changed it.

    The remotes are read at the try's start, and both sendings hold them as read then.
    """
    portal = Portal(clone.states.registration())
    tips = [branch["tip"] for branch in branches]
    standing = {"branches": branches, "remotes": clone.git.github_remotes()}
    held = portal.get("/repository")
    if held.status != ANSWERED:
        raise_refused(held)
    portal_tips = [branch["tip"] for branch in json.loads(held.text)["branches"]]
    answer = post_state(portal, clone.git.commits_reached(tips, portal_tips), standing)
    if answer.status == COMMIT_MISSING:
        answer = post_state(portal, clone.git.commits_reached(tips, []), standing)
    if answer.status != ANSWERED:
        raise_refused(answer)
    clone.states.clear_last_error()


def post_state(portal: Portal, commits: list[dict], standing: dict) -> Answer:
    """standing is the state's branches and remotes."""
    return portal.post("/repository", {"commits": commits, **standing})


def raise_refused(answer: Answer) -> None:
    raise PortalRefused(f"The portal answered {answer.status}: {answer.refusal()}")


# --- install and uninstall -----------------------------------------------------


def install() -> None:
    git = Git()
    clone = Clone.here(git)
    refuse_old_git(git)
    if git.is_shallow():
        raise Refusal("Refused: this clone is shallow: it holds only part of its history.")
    if git.config("core.hooksPath") is not None:
        raise Refusal("Refused: this clone keeps its hooks elsewhere, in core.hooksPath.")
    registration = Registration.from_mcp_file(clone.top())
    clone.refuse_a_hook_of_its_own()
    put_in_place(clone, registration)
    if note_and_send_once(clone):
        print(installed_line(clone, Portal(registration)))
    else:
        print(NOT_ANSWERED_LINE)


def note_and_send_once(clone: Clone) -> bool:
    """A human waits for install's line, so it makes one try, after a send that waits to try again.

    It notes only once that send has ended: a send of an older copy of the script cannot read the state.
    """
    with clone.states.locked_at_most(SEND_LOCK_FILE_NAME, INSTALL_WAIT_SECONDS):
        note_state(clone, None)
        return send_noted_states(clone, NO_FURTHER_TRY)


def refuse_old_git(git: Git) -> None:
    said = git.version()
    found = GIT_VERSION.search(said)
    if found is None or (int(found[1]), int(found[2])) < OLDEST_GIT:
        raise Refusal(f"Refused: {said} is older than git 2.28, which the hook needs.")


def put_in_place(clone: Clone, registration: Registration) -> None:
    clone.hooks.mkdir(parents=True, exist_ok=True)
    copy_script(clone.script_copy())
    clone.hook().write_text(HOOK_TEXT, encoding="utf-8")
    clone.hook().chmod(EXECUTABLE_MODE)
    clone.states.make()
    clone.states.write_registration(registration)


def copy_script(copy: Path) -> None:
    """Run from the copy itself, there is nothing to copy."""
    source = Path(os.path.abspath(__file__))
    if not (copy.exists() and os.path.samefile(source, copy)):
        shutil.copyfile(source, copy)


def installed_line(clone: Clone, portal: Portal) -> str:
    try:
        answer = portal.get("/commits")
    except NotAnswered:
        return NOT_ANSWERED_LINE
    last_error = clone.states.last_error()
    if last_error is not None or answer.status != ANSWERED:
        return f"Installed. The portal refused the commits: {last_error or answer.refusal()}"
    count = len(json.loads(answer.text)["commits"])
    return f"OK: the portal has {count} commits of this repository."


def uninstall() -> None:
    clone = Clone.here(Git())
    clone.refuse_a_hook_of_its_own()
    remove_file(clone.hook())
    remove_file(clone.script_copy())
    clone.states.remove()
    print("OK: the hook is removed.")


# --- The commands ------------------------------------------------------------


def main(arguments: list[str]) -> int:
    command = arguments[0] if arguments else ""
    if command == "note":
        note(arguments[1:])
    elif command == "send":
        send()
    elif command in ("install", "uninstall"):
        return run_with_refusals(install if command == "install" else uninstall)
    else:
        print("Usage: repository-script.py install | uninstall | note [process id] | send", file=sys.stderr)
        return 2
    return 0


def run_with_refusals(command) -> int:
    try:
        command()
    except Refusal as refusal:
        print(refusal, file=sys.stderr)
        return 1
    except (GitFailed, OSError) as error:
        print(f"Refused: {one_line(str(error))}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
