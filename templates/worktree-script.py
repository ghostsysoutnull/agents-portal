#!/usr/bin/env python3
"""The worktree script of the Agents Portal.

Every call of git for a clone's worktrees is in it. Python 3.9 or newer.

    list [--json]                   lists the clone's worktrees, and changes nothing
    install [--main-branch BRANCH]  names the main branch, puts a copy of this script
                                    in the clone, and tells the portal where the clone is

docs/design/worktrees.md, "The script", has the rules.
"""

from __future__ import annotations

import contextlib
import fcntl
import http.client
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Callable, Optional

OWN_FOLDER_NAME = "agents-portal-worktrees"
SCRIPT_COPY_NAME = "worktree.py"
LOCK_FILE_NAME = "lock"
FETCH_FILE_NAME = "FETCH_HEAD"
MAIN_BRANCH_SETTING = "agents-portal.mainBranch"
MCP_FILE_NAME = ".mcp.json"
MCP_SERVER_NAME = "agents-portal"
REBASE_FOLDERS = ("rebase-merge", "rebase-apply")

SHOWN_IGNORED = 10
SHORT_COMMIT_LENGTH = 7
NO_COMMIT = "0" * 40
IGNORED_MARK = "!!"
MOVED_MARKS = "RC"
PORTAL_WAIT_SECONDS = 30.0
TIMEOUT_VARIABLE = "PORTAL_SCRIPT_TIMEOUT"
ANSWERED = 200
REFUSED_EXIT = 1
GIT_NOT_THERE = 1
NOT_A_REPOSITORY = "not a git repository"
USAGE_EXIT = 2

NAME = re.compile(r"[a-z][a-z0-9-]{0,39}")
MCP_URL = re.compile(r"^(?P<address>.+)/mcp/(?P<project>[^/]+)$")

NOT_ANSWERED_LINE = "Installed. The portal did not answer: run install again when it runs."
USAGE = "Usage: worktree-script.py list [--json] | install [--main-branch BRANCH]"

BRINGING_UP_TO_DATE = "bringing up to date"
REMOVING = "removing"


class Refusal(Exception):
    """A reason not to go on, as the one line the human reads."""


class GitFailed(Exception):
    pass


class NotAnswered(Exception):
    """The portal gave no answer within the wait."""


# --- Git -------------------------------------------------------------------


class Git:
    """Runs git in a folder, with no optional locks, and reads what it says as UTF-8.

    A run of git that fails is a failure, raised as GitFailed: only git's own answer
    that something is not there is read as an answer.
    """

    def __init__(self, folder: str) -> None:
        self.folder = folder

    def run(self, *arguments: str) -> str:
        completed = self.completed(*arguments)
        if completed.returncode != 0:
            raise failure_of(arguments, completed)
        return completed.stdout

    def answer_if_there(self, *arguments: str) -> Optional[str]:
        """What git says, or None when it ends with 1, as config --get and rev-parse --verify
        --quiet do for what is not there."""
        completed = self.completed(*arguments)
        if completed.returncode == GIT_NOT_THERE:
            return None
        if completed.returncode != 0:
            raise failure_of(arguments, completed)
        return completed.stdout.strip()

    def is_in_a_clone(self) -> bool:
        completed = self.completed("rev-parse", "--git-dir")
        if completed.returncode == 0:
            return True
        if NOT_A_REPOSITORY in completed.stderr:
            return False
        raise failure_of(("rev-parse",), completed)

    def has(self, ref: str) -> bool:
        return self.answer_if_there("rev-parse", "--verify", "--quiet", f"{ref}^{{commit}}") is not None

    def count(self, *revisions: str) -> int:
        return int(self.run("rev-list", "--count", *revisions).strip())

    def setting(self, name: str) -> Optional[str]:
        return self.answer_if_there("config", "--get", name)

    def completed(self, *arguments: str) -> subprocess.CompletedProcess:
        """Git's messages in English, whatever the language, so that the script can read them."""
        try:
            return subprocess.run(
                ["git", "--no-optional-locks", *arguments],
                cwd=self.folder,
                env={**os.environ, "LC_ALL": "C"},
                stdin=subprocess.DEVNULL,
                capture_output=True,
                encoding="utf-8",
                errors="replace",
            )
        except OSError as error:
            raise GitFailed(f"git could not be run: {error}") from error


def failure_of(arguments: tuple, completed: subprocess.CompletedProcess) -> GitFailed:
    return GitFailed(f"git {arguments[0]} failed: {one_line(completed.stderr)}")


# --- The clone ----------------------------------------------------------------


class Listed:
    """A worktree as git worktree list --porcelain -z names it."""

    def __init__(self, fields: list[str]) -> None:
        values = dict(field.split(" ", 1) if " " in field else (field, "") for field in fields)
        self.folder = values["worktree"]
        self.commit = values.get("HEAD", NO_COMMIT)
        self.branch = short_branch(values.get("branch"))
        self.is_bare = "bare" in values
        self.is_locked = "locked" in values
        self.is_prunable = "prunable" in values


def short_branch(full_name: Optional[str]) -> Optional[str]:
    if full_name is None:
        return None
    return full_name[len("refs/heads/") :] if full_name.startswith("refs/heads/") else full_name


def listed_worktrees(porcelain: str) -> list[Listed]:
    """With -z each field ends with NUL, and each worktree with one more, so a folder is read as it
    is, a line break in its name included."""
    worktrees = []
    fields: list[str] = []
    for field in porcelain.split("\0"):
        if field:
            fields.append(field)
        elif fields:
            worktrees.append(Listed(fields))
            fields = []
    return worktrees


class MainBranch:
    """The branch the worktrees start from and are brought up to date with, as the config names it."""

    def __init__(self, name: Optional[str], git: Git, remotes: list[str]) -> None:
        self.name = name
        self.ref = None if name is None else ref_of(name, remotes)
        self.is_there = self.ref is not None and git.has(self.ref)

    def refusal(self) -> Optional[str]:
        if self.name is None:
            return "No main branch is named: run install."
        if not self.is_there:
            return f"The main branch {self.name} is not there: run install again with --main-branch."
        return None

    def last_part(self) -> Optional[str]:
        return None if self.name is None else self.name.rsplit("/", 1)[-1]


def ref_of(branch: str, remotes: list[str]) -> str:
    """A branch is on a remote when its first part, before /, is a remote of the clone."""
    if "/" in branch and branch.split("/", 1)[0] in remotes:
        return f"refs/remotes/{branch}"
    return f"refs/heads/{branch}"


class Clone:
    """The clone the script runs in: its worktrees as git lists them, its main branch and its own folder."""

    def __init__(self, git: Git, worktrees: list[Listed]) -> None:
        self.git = git
        self.listed = worktrees
        self.main_folder = worktrees[0].folder
        common = git.run("rev-parse", "--git-common-dir").strip()
        self.common = Path(os.path.abspath(os.path.join(git.folder, common)))
        self.remotes = git.run("remote").split()
        self.main_branch = MainBranch(git.setting(MAIN_BRANCH_SETTING), git, self.remotes)

    @classmethod
    def here(cls) -> Clone:
        git = Git(os.getcwd())
        if not git.is_in_a_clone():
            raise Refusal(f"{git.folder} is in no git clone.")
        worktrees = listed_worktrees(git.run("worktree", "list", "--porcelain", "-z"))
        if worktrees[0].is_bare:
            raise Refusal("A bare clone has no main folder.")
        return cls(git, worktrees)

    def own_folder(self) -> Path:
        return self.common / OWN_FOLDER_NAME

    def is_changing(self) -> bool:
        """Whether a run that changes the clone holds the lock: taken shared without waiting, and let go at once.

        Shared, so that another list at the same moment does not read as a change.
        """
        lock_file = self.own_folder() / LOCK_FILE_NAME
        if not lock_file.is_file():
            return False
        with open(lock_file) as lock:
            try:
                fcntl.flock(lock, fcntl.LOCK_SH | fcntl.LOCK_NB)
            except BlockingIOError:
                return True
            fcntl.flock(lock, fcntl.LOCK_UN)
            return False

    def last_fetch(self) -> Optional[str]:
        """The newest change of a FETCH_HEAD, of the clone's git folder or of a worktree's."""
        worktree_files = self.common.glob(f"worktrees/*/{FETCH_FILE_NAME}")
        fetch_files = [self.common / FETCH_FILE_NAME, *worktree_files]
        times = [path.stat().st_mtime for path in fetch_files if path.is_file()]
        if not times:
            return None
        return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(max(times)))

    def name_of(self, folder: str) -> Optional[str]:
        """A worktree's folder is beside the main folder, named after it and the name."""
        main = Path(self.main_folder)
        path = Path(folder)
        prefix = f"{main.name}-"
        if path.parent != main.parent or not path.name.startswith(prefix):
            return None
        name = path.name[len(prefix) :]
        return name if NAME.fullmatch(name) else None


# --- A worktree, as list reads it --------------------------------------------


class Worktree:
    """A worktree of the clone, with what is read from its folder unless that is gone."""

    def __init__(self, clone: Clone, listed: Listed) -> None:
        self.folder = listed.folder
        self.name = clone.name_of(listed.folder)
        self.is_main = listed.folder == clone.main_folder
        self.is_locked = listed.is_locked
        self.is_gone = listed.is_prunable or not Path(listed.folder).is_dir()
        self.branch = listed.branch
        self.commit = None if listed.commit == NO_COMMIT else listed.commit
        self.behind = commits_behind(clone, self.commit)
        self.not_pushed = count_from(clone.git, self.commit, "--remotes")
        self.removal_commits = self.not_pushed if clone.remotes else commits_off_main(clone, self.commit)
        own_git = Git(listed.folder)
        self.status = None if self.is_gone else Status(own_git)
        self.is_rebasing = not self.is_gone and is_rebasing(own_git)

    def refusal(self, action: str, main_branch: MainBranch) -> Optional[str]:
        """The line the script refuses the action with, by "The rules of a refusal", or None."""
        return (
            main_branch.refusal()
            or self.name_refusal(main_branch)
            or self.state_refusal(action)
            or self.work_refusal(action)
        )

    def name_refusal(self, main_branch: MainBranch) -> Optional[str]:
        if self.is_main:
            return "The main folder is not changed."
        if self.name is None:
            return "This worktree was not made under a name."
        if self.name == main_branch.last_part():
            return "A name is lower-case letters, digits and dashes, and not the main branch's."
        return None

    def state_refusal(self, action: str) -> Optional[str]:
        """A worktree whose folder is gone passes the rows that read its folder, for removing."""
        if self.is_locked:
            return "It is locked: unlock it with git worktree unlock."
        if self.is_gone and action == BRINGING_UP_TO_DATE:
            return "Its folder is gone: remove it."
        if self.is_rebasing:
            return (
                "A rebase is under way there: finish it with git rebase --continue, "
                "or undo it with git rebase --abort."
            )
        if self.branch is None:
            return "A worktree with no branch is not changed."
        if self.branch != self.name:
            return f"It is not on its branch {self.name}."
        return None

    def work_refusal(self, action: str) -> Optional[str]:
        if self.status is not None and self.status.not_committed > 0:
            return not_committed_line(self.status.not_committed)
        if action == REMOVING and self.removal_commits > 0:
            return not_pushed_line(self.removal_commits, self.branch)
        return None

    def answer(self, main_branch: MainBranch) -> dict:
        return {
            "folder": self.folder,
            "name": self.name,
            "main": self.is_main,
            "gone": self.is_gone,
            "branch": self.branch,
            "head": None if self.commit is None else self.commit[:SHORT_COMMIT_LENGTH],
            "behind": self.behind,
            "notPushed": self.not_pushed,
            "notCommitted": None if self.status is None else self.status.not_committed,
            "ignored": None if self.status is None else self.status.ignored[:SHOWN_IGNORED],
            "ignoredCount": None if self.status is None else len(self.status.ignored),
            "upToDateRefusal": self.refusal(BRINGING_UP_TO_DATE, main_branch),
            "removeRefusal": self.refusal(REMOVING, main_branch),
        }


def not_committed_line(count: int) -> str:
    if count == 1:
        return "1 file there is not committed."
    return f"{count:,} files there are not committed."


def not_pushed_line(count: int, branch: Optional[str]) -> str:
    if count == 1:
        return f"1 commit of {branch} is not pushed."
    return f"{count:,} commits of {branch} are not pushed."


def commits_behind(clone: Clone, commit: Optional[str]) -> Optional[int]:
    """The commits of the main branch that the commit does not have, as the clone has the main branch now."""
    main_branch = clone.main_branch
    if commit is None or not main_branch.is_there:
        return None
    return clone.git.count(main_branch.ref, "--not", commit)


def commits_off_main(clone: Clone, commit: Optional[str]) -> int:
    main_branch = clone.main_branch
    if not main_branch.is_there:
        return count_from(clone.git, commit, "--remotes")
    return count_from(clone.git, commit, main_branch.ref)


def count_from(git: Git, commit: Optional[str], left_out: str) -> int:
    """The commits of the commit that left_out does not have."""
    if commit is None:
        return 0
    return git.count(commit, "--not", left_out)


def is_rebasing(git: Git) -> bool:
    git_folder = Path(git.run("rev-parse", "--absolute-git-dir").strip())
    return any((git_folder / name).exists() for name in REBASE_FOLDERS)


class Status:
    """What git's status says of a worktree's files: those changed or new, and the entries it ignores."""

    def __init__(self, git: Git) -> None:
        output = git.run("status", "--porcelain", "-z", "--untracked-files=all", "--ignored=matching")
        entries = status_entries(output)
        self.ignored = [entry[len(IGNORED_MARK) + 1 :] for entry in entries if entry.startswith(IGNORED_MARK)]
        self.not_committed = len(entries) - len(self.ignored)


def status_entries(output: str) -> list[str]:
    """With -z an entry of a file moved or copied is followed by the path it came from, which is no entry."""
    fields = output.split("\0")
    entries = []
    index = 0
    while index < len(fields):
        entry = fields[index]
        index += 1
        if entry == "":
            continue
        entries.append(entry)
        if any(mark in MOVED_MARKS for mark in entry[:2]):
            index += 1
    return entries


# --- list ----------------------------------------------------------------------


def list_worktrees(as_json: bool) -> None:
    clone = Clone.here()
    main, *others = [Worktree(clone, listed) for listed in clone.listed]
    worktrees = [main, *sorted(others, key=lambda worktree: worktree.folder)]
    answer = {
        "clone": {
            "folder": clone.main_folder,
            "mainBranch": clone.main_branch.name,
            "lastFetch": clone.last_fetch(),
            "changing": clone.is_changing(),
        },
        "worktrees": [worktree.answer(clone.main_branch) for worktree in worktrees],
    }
    print(json.dumps(answer) if as_json else human_lines(answer))


def human_lines(answer: dict) -> str:
    clone = answer["clone"]
    lines = [
        f"The clone at {clone['folder']}",
        f"  main branch: {clone['mainBranch'] or 'none named: run install'}",
        f"  last fetch: {clone['lastFetch'] or 'not known'}",
    ]
    if clone["changing"]:
        lines.append("  a worktree of it is being changed now")
    for worktree in answer["worktrees"]:
        lines.extend(["", *worktree_lines(worktree)])
    return "\n".join(lines)


def worktree_lines(worktree: dict) -> list[str]:
    title = "the main folder" if worktree["main"] else f"the worktree {worktree['name'] or 'with no name'}"
    if worktree["gone"]:
        return [f"{worktree['folder']}: {title}, its folder is gone", *refusal_lines(worktree)]
    on = f"on {worktree['branch']}" if worktree["branch"] else "on no branch"
    behind = "not known" if worktree["behind"] is None else f"{worktree['behind']:,}"
    return [
        f"{worktree['folder']}: {title}, {on} at {worktree['head'] or 'no commit'}",
        f"  behind: {behind}, not pushed: {worktree['notPushed']:,}, not committed: {worktree['notCommitted']:,}",
        *refusal_lines(worktree),
    ]


def refusal_lines(worktree: dict) -> list[str]:
    return [
        f"  bring up to date: {worktree['upToDateRefusal'] or 'can be'}",
        f"  remove: {worktree['removeRefusal'] or 'can be'}",
    ]


# --- install -----------------------------------------------------------------------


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
                f"{MCP_FILE_NAME} at the top of the working tree has no url of the server "
                f"{MCP_SERVER_NAME} under mcpServers that ends in /mcp/{{project}}."
            )
        return cls(match["address"] + "/api", match["project"])


def install(named_branch: Optional[str]) -> None:
    """Each step writes its part anew; a step that fails leaves what the steps before it wrote."""
    registration = Registration.from_mcp_file(top_folder(Git(os.getcwd())))
    clone = Clone.here()
    branch = main_branch_for(clone, named_branch)
    clone.git.run("config", MAIN_BRANCH_SETTING, branch)
    copy_script(clone.own_folder())
    try:
        tell_portal(registration, clone.main_folder)
    except NotAnswered:
        print(NOT_ANSWERED_LINE)
        return
    print(f"OK: the portal knows this clone at {clone.main_folder}, and its main branch is {branch}.")


def top_folder(git: Git) -> Path:
    """The top of the working tree, or the folder itself where there is none, as in a bare clone."""
    if not git.is_in_a_clone() or git.run("rev-parse", "--is-inside-work-tree").strip() != "true":
        return Path(git.folder)
    return Path(git.run("rev-parse", "--show-toplevel").strip())


def main_branch_for(clone: Clone, named: Optional[str]) -> str:
    """The first of the five sources that holds, in the order of "The main branch"."""
    if named is not None:
        if not clone.git.has(ref_of(named, clone.remotes)):
            raise Refusal(f"The branch {named} is not there.")
        return named
    for source in MAIN_BRANCH_SOURCES:
        branch = source(clone)
        if branch is not None:
            return branch
    raise Refusal(
        "No main branch could be named: name it with --main-branch, such as --main-branch origin/main."
    )


def branch_in_config(clone: Clone) -> Optional[str]:
    return clone.main_branch.name if clone.main_branch.is_there else None


def branch_followed(clone: Clone) -> Optional[str]:
    """for-each-ref writes an empty upstream for a branch that follows none, where @{upstream} fails."""
    own = main_folder_branch(clone)
    if own is None:
        return None
    upstream = clone.git.run("for-each-ref", "--format=%(upstream)%00%(upstream:short)", f"refs/heads/{own}")
    fields = upstream.strip().split("\0")
    if len(fields) != 2 or not fields[0] or not clone.git.has(fields[0]):
        return None
    return fields[1]


def branch_of_the_one_remote(clone: Clone) -> Optional[str]:
    """As the clone knows the remote's branches: nothing is fetched."""
    own = main_folder_branch(clone)
    if own is None or len(clone.remotes) != 1:
        return None
    branch = f"{clone.remotes[0]}/{own}"
    return branch if clone.git.has(f"refs/remotes/{branch}") else None


def branch_of_no_remote(clone: Clone) -> Optional[str]:
    own = main_folder_branch(clone)
    if own is None or clone.remotes or not clone.git.has(f"refs/heads/{own}"):
        return None
    return own


def main_folder_branch(clone: Clone) -> Optional[str]:
    return clone.listed[0].branch


MAIN_BRANCH_SOURCES: list[Callable[[Clone], Optional[str]]] = [
    branch_in_config,
    branch_followed,
    branch_of_the_one_remote,
    branch_of_no_remote,
]


def copy_script(own_folder: Path) -> None:
    """Under another name first, then renamed, so that a copy is never half written."""
    own_folder.mkdir(parents=True, exist_ok=True)
    written = own_folder / f".{SCRIPT_COPY_NAME}.part"
    shutil.copyfile(os.path.abspath(__file__), written)
    os.replace(written, own_folder / SCRIPT_COPY_NAME)


def tell_portal(registration: Registration, main_folder: str) -> None:
    """Refused with the portal's line when it answers with anything but 200."""
    address = f"{registration.api}/projects/{registration.project}/clone"
    status, text = post(address, {"folder": main_folder})
    if status != ANSWERED:
        raise Refusal(refusal_in(text))


def post(address: str, body: dict) -> tuple[int, str]:
    """Straight to the portal, whatever proxy is set. The portal writes nothing before its answer,
    so the wait for its first byte is the wait for the whole."""
    request = urllib.request.Request(
        address,
        data=json.dumps(body).encode("utf-8"),
        headers={"content-type": "application/json"},
        method="POST",
    )
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        with opener.open(request, timeout=portal_wait_seconds()) as response:
            return response.status, read_text(response)
    except urllib.error.HTTPError as error:
        return error.code, read_text(error)
    except (OSError, socket.timeout, http.client.HTTPException) as error:
        raise NotAnswered(str(error)) from error


def read_text(response) -> str:
    return response.read().decode("utf-8", errors="replace")


def refusal_in(text: str) -> str:
    """The portal's line, from {"refusal": ...}, or the text as it came."""
    with contextlib.suppress(ValueError, KeyError, TypeError):
        return str(json.loads(text)["refusal"])
    return one_line(text)


def portal_wait_seconds() -> float:
    """The design's 30 seconds, more than the portal's 20 for list, or what a test sets."""
    with contextlib.suppress(KeyError, ValueError):
        return float(os.environ[TIMEOUT_VARIABLE])
    return PORTAL_WAIT_SECONDS


# --- The commands ------------------------------------------------------------


def main(arguments: list[str]) -> int:
    command, options = (arguments[0], arguments[1:]) if arguments else ("", [])
    if command == "list" and options in ([], ["--json"]):
        return run_listing(options == ["--json"])
    if command == "install" and options == []:
        return run_install(None)
    if command == "install" and len(options) == 2 and options[0] == "--main-branch":
        return run_install(options[1])
    print(USAGE, file=sys.stderr)
    return USAGE_EXIT


def run_listing(as_json: bool) -> int:
    """With --json a refusal is a JSON text on the standard output; without, a line on the error output.

    A failure of git writes nothing on the standard output, so the portal reads it as a failure.
    """
    try:
        list_worktrees(as_json)
    except Refusal as refusal:
        if as_json:
            print(json.dumps({"refusal": str(refusal)}))
        else:
            print(refusal, file=sys.stderr)
        return REFUSED_EXIT
    except (GitFailed, OSError) as error:
        print(one_line(str(error)), file=sys.stderr)
        return REFUSED_EXIT
    return 0


def run_install(named_branch: Optional[str]) -> int:
    try:
        install(named_branch)
    except (Refusal, GitFailed, OSError) as refusal:
        print(f"Refused: {one_line(str(refusal))}", file=sys.stderr)
        return REFUSED_EXIT
    return 0


def one_line(text: str) -> str:
    return " ".join(text.split())


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
