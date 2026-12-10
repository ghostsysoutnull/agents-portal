#!/usr/bin/env python3
"""The worktree script of the Agents Portal.

Every call of git for a clone's worktrees is in it. Python 3.9 or newer.

    list [--json]                   lists the clone's worktrees, and changes nothing
    install [--main-branch BRANCH]  names the main branch, puts a copy of this script
                                    in the clone, and tells the portal where the clone is
    make NAME [OPTIONS]             makes the worktree NAME on its branch NAME
    bring-up-to-date NAME [OPTIONS] writes its branch's commits anew on the main branch
    remove NAME [OPTIONS]           removes the worktree NAME and its branch

    OPTIONS, in any order: --json, --undo-conflict, --asked, --session N

docs/design/worktrees.md, "The script", has the rules.
"""

from __future__ import annotations

import contextlib
import fcntl
import hashlib
import http.client
import json
import os
import re
import shutil
import signal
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
MAKING_ENDING = ".making"
LOCKED_WHILE_MAKING = "initializing"
SUBMODULE_MODE = "160000"
SUBMODULES_FOLDER = "modules"
SETTINGS_FILE = Path(".claude") / "settings.local.json"
SETTINGS_MARK_NAME = "agents-portal-settings-copied"
SETTINGS_PART_NAME = "agents-portal-settings.part"
STEPS_FILE = Path(".agents-portal") / "worktree-steps.sh"

SHOWN_IGNORED = 10
SHORT_COMMIT_LENGTH = 7
NO_COMMIT = "0" * 40
IGNORED_MARK = "!!"
MOVED_MARKS = "RC"
SHOWN_CONFLICTS = 10
SHOWN_STEPS_LINES = 20
INSTALL_WAIT_SECONDS = 30.0
PORTAL_WAIT_SECONDS = 5.0
TIMEOUT_VARIABLE = "PORTAL_SCRIPT_TIMEOUT"
LOCK_WAIT_SECONDS = 2.0
LOCK_TRY_EVERY_SECONDS = 0.1
FETCH_LIMIT_SECONDS = 120.0
FETCH_LIMIT_VARIABLE = "WORKTREE_FETCH_LIMIT"
STEPS_LIMIT_SECONDS = 600.0
STEPS_LIMIT_VARIABLE = "WORKTREE_STEPS_LIMIT"
STOP_GRACE_SECONDS = 5.0
STOP_POLL_SECONDS = 0.05
SECONDS_IN_A_MINUTE = 60
ANSWERED = 200
REFUSED_EXIT = 1
GIT_NOT_THERE = 1
NOT_A_REPOSITORY = "not a git repository"
USAGE_EXIT = 2

NAME = re.compile(r"[a-z][a-z0-9-]{0,39}")
SESSION_NUMBER = re.compile(r"[1-9][0-9]*")
SAFE_IN_A_WORD = re.compile(r"[A-Za-z0-9/._-]+")
MCP_URL = re.compile(r"^(?P<address>.+)/mcp/(?P<project>[^/]+)$")

NOT_ANSWERED_LINE = "Installed. The portal did not answer: run install again when it runs."
USAGE = (
    "Usage: worktree-script.py list [--json] | install [--main-branch BRANCH]"
    " | make|bring-up-to-date|remove NAME [--json] [--undo-conflict] [--asked] [--session N]"
)

BRINGING_UP_TO_DATE = "bringing up to date"
REMOVING = "removing"

AT_WORK_NOT_SEEN = "a session at work there is not seen."
THEN_BRING_UP_TO_DATE = "Then bring it up to date: that copies the approval of the portal and runs the steps."
NO_REGISTRATION_WARNING = (
    "This worktree has no registration of the portal: commit .mcp.json and .claude in the main folder, "
    "push them, and bring this worktree up to date."
)


class Refusal(Exception):
    """A reason not to go on, as the one line the human reads."""


class GitFailed(Exception):
    """A run of git that failed, with git's own line when git wrote one."""

    def __init__(self, message: str, git_line: str = "") -> None:
        super().__init__(message)
        self.git_line = git_line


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

    def run_within(self, limit_seconds: float, *arguments: str) -> None:
        """As run, and stopped with every program under it when it is not done within the limit."""
        program = Program(["git", "--no-optional-locks", *arguments], self.folder, git_environment())
        try:
            completed = program.run_within(limit_seconds, KEPT_APART)
        except OSError as error:
            raise GitFailed(f"git could not be run: {error}") from error
        if completed.returncode != 0:
            raise failure_of(arguments, completed)

    def completed(self, *arguments: str) -> subprocess.CompletedProcess:
        try:
            return subprocess.run(
                ["git", "--no-optional-locks", *arguments],
                cwd=self.folder,
                env=git_environment(),
                stdin=subprocess.DEVNULL,
                capture_output=True,
                encoding="utf-8",
                errors="replace",
            )
        except OSError as error:
            raise GitFailed(f"git could not be run: {error}") from error


def git_environment() -> dict:
    """Git's messages in English, whatever the language, so that the script can read them."""
    return {**os.environ, "LC_ALL": "C"}


def failure_of(arguments: tuple, completed: subprocess.CompletedProcess) -> GitFailed:
    git_line = one_line(completed.stderr)
    return GitFailed(f"git {arguments[0]} failed: {git_line}", git_line)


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
        self.lock_reason = values.get("locked")
        self.prunable_reason = values.get("prunable")

    def is_locked_while_making(self) -> bool:
        """A making killed during git worktree add leaves its worktree locked so."""
        return self.lock_reason == LOCKED_WHILE_MAKING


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
        is_on_a_remote = self.ref is not None and self.ref.startswith("refs/remotes/")
        self.remote = name.split("/", 1)[0] if is_on_a_remote else None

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
        self.common = common_folder_of(git)
        self.remotes = git.run("remote").split()
        self.main_branch = MainBranch(git.setting(MAIN_BRANCH_SETTING), git, self.remotes)
        self.main_git = Git(self.main_folder)
        remote_branch = git.run("for-each-ref", "--count=1", "--format=%(refname)", "refs/remotes/")
        self.has_remote_branch = remote_branch.strip() != ""

    @classmethod
    def here(cls) -> Clone:
        git = Git(os.getcwd())
        return cls(git, listed_in_a_clone(git))

    @staticmethod
    def own_folder_here() -> Path:
        """The script's own folder in the clone of the folder the run started in, read before the lock: only
        what the clone's own two refusals need."""
        git = Git(os.getcwd())
        listed_in_a_clone(git)
        return common_folder_of(git) / OWN_FOLDER_NAME

    def own_folder(self) -> Path:
        return self.common / OWN_FOLDER_NAME

    def making_file(self, name: str) -> Path:
        return self.own_folder() / f"{name}{MAKING_ENDING}"

    def folder_of(self, name: str) -> str:
        main = Path(self.main_folder)
        return str(main.parent / f"{main.name}-{name}")

    def listed_at(self, folder: str) -> Optional[Listed]:
        """The worktree of that folder as git listed it when the run began."""
        return next((listed for listed in self.listed[1:] if listed.folder == folder), None)

    def list_again(self, folder: str) -> Optional[Listed]:
        """The worktree of that folder as git lists it now."""
        worktrees = listed_worktrees(self.main_git.run("worktree", "list", "--porcelain", "-z"))
        return next((listed for listed in worktrees[1:] if listed.folder == folder), None)

    def is_branch_there(self, branch: str) -> bool:
        return self.main_git.has(f"refs/heads/{branch}")

    def worktree_on(self, branch: str) -> Optional[Listed]:
        return next((listed for listed in self.listed if listed.branch == branch), None)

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


def listed_in_a_clone(git: Git) -> list[Listed]:
    """Git's list of the clone's worktrees, the main folder first, refused in no clone and in a bare one."""
    if not git.is_in_a_clone():
        raise Refusal(f"{git.folder} is in no git clone.")
    worktrees = listed_worktrees(git.run("worktree", "list", "--porcelain", "-z"))
    if worktrees[0].is_bare:
        raise Refusal("A bare clone has no main folder.")
    return worktrees


def common_folder_of(git: Git) -> Path:
    """The git folder all worktrees of the clone share."""
    common = git.run("rev-parse", "--git-common-dir").strip()
    return Path(os.path.abspath(os.path.join(git.folder, common)))


# --- A worktree, as list reads it --------------------------------------------


class Worktree:
    """A worktree of the clone, with what is read from its folder unless git can no longer read it there."""

    def __init__(self, clone: Clone, listed: Listed) -> None:
        self.folder = listed.folder
        self.name = clone.name_of(listed.folder)
        self.is_main = listed.folder == clone.main_folder
        self.is_locked = listed.is_locked
        self.is_making_cut_short = (
            self.name is not None and listed.is_locked_while_making() and clone.making_file(self.name).exists()
        )
        self.branch = listed.branch
        self.commit = None if listed.commit == NO_COMMIT else listed.commit
        self.behind = commits_behind(clone, self.commit)
        self.not_pushed = count_from(clone.git, self.commit, "--remotes")
        self.removal_commits = commits_a_removal_loses(clone, self.commit, self.not_pushed)
        self.is_folder_gone = not Path(listed.folder).is_dir()
        self.unread_reason = None if self.is_folder_gone else listed.prunable_reason
        self.contents = None
        if not self.is_folder_gone and self.unread_reason is None:
            self.read_folder(clone.main_folder)

    def read_folder(self, main_folder: str) -> None:
        """A folder git cannot read as a worktree, such as one with a broken .git, is read as one git marks
        prunable."""
        try:
            self.contents = WorktreeContents.read(main_folder, self.folder)
        except NotReadAsWorktree as unread:
            self.unread_reason = str(unread)

    def is_gone(self) -> bool:
        return self.is_folder_gone or self.unread_reason is not None

    def refusal(self, action: str, main_branch: MainBranch) -> Optional[str]:
        """The line the script refuses the action with, by "The rules of a refusal", or None."""
        return (
            main_branch.refusal()
            or self.place_refusal()
            or self.name_refusal(main_branch)
            or self.state_refusal(action)
            or self.work_refusal(action)
        )

    def place_refusal(self) -> Optional[str]:
        if self.is_main:
            return "The main folder is not changed."
        if self.name is None:
            return "This worktree was not made under a name."
        if self.unread_reason is not None:
            return (
                f"Git no longer reads {self.folder} as a worktree: {self.unread_reason}. "
                "Look at it, then mend it or remove it at the terminal."
            )
        return None

    def name_refusal(self, main_branch: MainBranch) -> Optional[str]:
        if self.name == main_branch.last_part():
            return NOT_A_NAME_LINE
        if self.is_making_cut_short:
            return making_cut_short_line(self.name, self.folder)
        return None

    def state_refusal(self, action: str) -> Optional[str]:
        """A worktree whose folder is gone passes the rows that read its folder, for removing."""
        if self.is_locked:
            return "It is locked: unlock it with git worktree unlock."
        if self.is_folder_gone and action == BRINGING_UP_TO_DATE:
            return "Its folder is gone: remove it."
        if self.contents is not None and self.contents.is_rebasing:
            return REBASE_UNDER_WAY_LINE
        if self.branch is None:
            return "A worktree with no branch is not changed."
        if self.branch != self.name:
            return f"It is not on its branch {self.name}."
        return None

    def work_refusal(self, action: str) -> Optional[str]:
        if self.contents is not None and self.contents.status.not_committed > 0:
            return not_committed_line(self.contents.status.not_committed)
        if action != REMOVING:
            return None
        if self.removal_commits > 0:
            return not_pushed_line(self.removal_commits, self.branch)
        if self.contents is not None and self.contents.has_submodules():
            return SUBMODULES_LINE
        return None

    def answer(self, main_branch: MainBranch) -> dict:
        status = None if self.contents is None else self.contents.status
        return {
            "folder": self.folder,
            "name": self.name,
            "main": self.is_main,
            "gone": self.is_gone(),
            "branch": self.branch,
            "head": short_commit(self.commit),
            "behind": self.behind,
            "notPushed": self.not_pushed,
            "notCommitted": None if status is None else status.not_committed,
            "ignored": None if status is None else status.ignored[:SHOWN_IGNORED],
            "ignoredCount": None if status is None else len(status.ignored),
            "upToDateRefusal": self.refusal(BRINGING_UP_TO_DATE, main_branch),
            "removeRefusal": self.refusal(REMOVING, main_branch),
        }


NOT_A_NAME_LINE = "A name is lower-case letters, digits and dashes, and not the main branch's."
REBASE_UNDER_WAY_LINE = (
    "A rebase is under way there: finish it with git rebase --continue, or undo it with git rebase --abort."
)
SUBMODULES_LINE = (
    "It holds submodules, which git does not remove: "
    "remove it at the terminal with git worktree remove --force once its work is saved."
)


def making_cut_short_line(name: str, folder: str) -> str:
    return (
        f"A making of {name} was cut short: look at {folder}, "
        f"then remove it with git worktree remove -f -f {folder} before you make it again."
    )


def short_commit(commit: Optional[str]) -> Optional[str]:
    return None if commit is None else commit[:SHORT_COMMIT_LENGTH]


class NotReadAsWorktree(Exception):
    """Git's reason why it does not read a folder as a worktree."""


class WorktreeContents:
    """What is read in a worktree's folder: its own git folder, git's status, a rebase, and its submodules."""

    def __init__(self, git: Git, git_folder: Path, settings: SettingsCopy) -> None:
        self.git = git
        self.git_folder = git_folder
        self.settings = settings
        self.status = Status(git, settings)
        self.is_rebasing = is_rebase_under_way(git_folder)

    @classmethod
    def read(cls, main_folder: str, folder: str) -> WorktreeContents:
        git = Git(folder)
        try:
            git_folder = Path(git.run("rev-parse", "--absolute-git-dir").strip())
        except GitFailed as failure:
            if not failure.git_line:
                raise
            raise NotReadAsWorktree(failure.git_line.replace("fatal: ", "", 1)) from failure
        return cls(git, git_folder, SettingsCopy(main_folder, folder, git_folder))

    def has_submodules(self) -> bool:
        """A submodule is set up when its folder holds a .git, or the worktree's own git folder holds modules."""
        if (self.git_folder / SUBMODULES_FOLDER).exists():
            return True
        return any(os.path.lexists(os.path.join(self.git.folder, path, ".git")) for path in self.submodule_paths())

    def submodule_paths(self) -> list[str]:
        """Each entry of the index of mode 160000, with or without a .gitmodules."""
        entries = self.git.run("ls-files", "--stage", "-z").split("\0")
        paths = []
        for entry in entries:
            if entry.startswith(f"{SUBMODULE_MODE} ") and "\t" in entry:
                paths.append(entry.split("\t", 1)[1])
        return paths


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


def commits_a_removal_loses(clone: Clone, commit: Optional[str], not_pushed: int) -> int:
    """With a branch of a remote in the clone, the commits not pushed. With none, every commit is not pushed,
    so the commits the main branch lacks."""
    return not_pushed if clone.has_remote_branch else commits_off_main(clone, commit)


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


class Status:
    """What git's status says of a worktree's files: those changed or new, and the entries it ignores.

    The settings file the script copied, when git does not ignore it, counts among the ignored, as it goes
    with the folder.
    """

    def __init__(self, git: Git, settings: SettingsCopy) -> None:
        output = git.run("status", "--porcelain", "-z", "--untracked-files=all", "--ignored=matching")
        entries = status_entries(output)
        ignored = [entry[len(IGNORED_MARK) + 1 :] for entry in entries if entry.startswith(IGNORED_MARK)]
        changed = [entry for entry in entries if not entry.startswith(IGNORED_MARK)]
        self.holds_settings_copy = COPIED_SETTINGS_ENTRY in changed and settings.is_copy()
        if self.holds_settings_copy:
            changed.remove(COPIED_SETTINGS_ENTRY)
            ignored.insert(0, SETTINGS_FILE.as_posix())
        self.ignored = ignored
        self.not_committed = len(changed)


COPIED_SETTINGS_ENTRY = f"?? {SETTINGS_FILE.as_posix()}"


def is_rebase_under_way(git_folder: Path) -> bool:
    return any((git_folder / name).exists() for name in REBASE_FOLDERS)


class SettingsCopy:
    """The main folder's .claude/settings.local.json in a worktree, as the script copies it, with a mark.

    The mark, in the worktree's own git folder, holds the SHA-256 of what was copied, so a file changed since
    is the human's own.
    """

    def __init__(self, main_folder: str, folder: str, git_folder: Path) -> None:
        self.source = Path(main_folder) / SETTINGS_FILE
        self.target = Path(folder) / SETTINGS_FILE
        self.mark = git_folder / SETTINGS_MARK_NAME
        self.part = git_folder / SETTINGS_PART_NAME

    def is_copy(self) -> bool:
        try:
            return self.mark.read_text(encoding="utf-8").strip() == sha256_of(self.target.read_bytes())
        except OSError:
            return False

    def copy_when_missing(self) -> None:
        """The mark first, then the copy under another name in the git folder, renamed into the worktree, so that
        a run cut short leaves no new file among the worktree's files."""
        if not self.source.is_file() or os.path.lexists(self.target):
            return
        content = self.source.read_bytes()
        self.mark.write_text(sha256_of(content), encoding="utf-8")
        self.part.write_bytes(content)
        self.target.parent.mkdir(exist_ok=True)
        os.replace(self.part, self.target)

    def delete(self) -> None:
        self.target.unlink()


def sha256_of(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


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
    name_main_branch(clone, branch)
    copy_script(clone.own_folder())
    try:
        tell_portal(registration, clone.main_folder)
    except NotAnswered:
        print(NOT_ANSWERED_LINE)
        return
    print(f"OK: the portal knows this clone at {clone.main_folder}, and its main branch is {branch}.")


def name_main_branch(clone: Clone, branch: str) -> None:
    """Written only when it differs, so that an install meets no make that writes the config at the same
    moment: git refuses a write while another holds config.lock."""
    if branch != clone.main_branch.name:
        clone.git.run("config", MAIN_BRANCH_SETTING, branch)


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
    status, text = post(address, {"folder": main_folder}, portal_wait_seconds(INSTALL_WAIT_SECONDS))
    if status != ANSWERED:
        raise Refusal(refusal_in(text))


def post(address: str, body: dict, wait_seconds: float) -> tuple[int, str]:
    request = urllib.request.Request(
        address,
        data=json.dumps(body).encode("utf-8"),
        headers={"content-type": "application/json"},
        method="POST",
    )
    return call_portal(request, wait_seconds)


def get(address: str, wait_seconds: float) -> tuple[int, str]:
    return call_portal(urllib.request.Request(address), wait_seconds)


def call_portal(request: urllib.request.Request, wait_seconds: float) -> tuple[int, str]:
    """Straight to the portal, whatever proxy is set. The portal writes nothing before its answer,
    so the wait for its first byte is the wait for the whole."""
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        with opener.open(request, timeout=wait_seconds) as response:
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


def portal_wait_seconds(default_seconds: float) -> float:
    """The design's wait, or the one a test sets for every wait on the portal."""
    return seconds_set_in(TIMEOUT_VARIABLE, default_seconds)


def seconds_set_in(variable: str, default_seconds: float) -> float:
    with contextlib.suppress(KeyError, ValueError):
        return float(os.environ[variable])
    return default_seconds


# --- Programs stopped at their limit ---------------------------------------------------

KEPT_APART = {"stdout": subprocess.PIPE, "stderr": subprocess.PIPE}
KEPT_TOGETHER = {"stdout": subprocess.PIPE, "stderr": subprocess.STDOUT}
AT_THE_TERMINAL: dict = {}


class StoppedAtLimit(Exception):
    """A program not done within its limit, stopped with every program under it, and what it wrote."""

    def __init__(self, output: Optional[str]) -> None:
        super().__init__("stopped at its limit")
        self.output = output


class Program:
    """A program the script runs in a folder, with no input. It stays in the script's own process group, so
    that Ctrl+C at the terminal, and the portal stopping the script's group, reach it too."""

    def __init__(self, command: list[str], folder: str, environment: Optional[dict] = None) -> None:
        self.command = command
        self.folder = folder
        self.environment = environment

    def run_within(self, limit_seconds: float, streams: dict) -> subprocess.CompletedProcess:
        process = subprocess.Popen(
            self.command,
            cwd=self.folder,
            env=self.environment,
            stdin=subprocess.DEVNULL,
            encoding="utf-8",
            errors="replace",
            **streams,
        )
        try:
            output, error_output = process.communicate(timeout=limit_seconds)
        except subprocess.TimeoutExpired:
            stop_with_everything_under(process)
            output, _ = process.communicate()
            raise StoppedAtLimit(output) from None
        return subprocess.CompletedProcess(self.command, process.returncode, output, error_output)


def stop_with_everything_under(process: subprocess.Popen) -> None:
    """SIGTERM to each, then SIGKILL to those of the same ones still there after the grace. They are found once,
    by their parent: once git has ended, its ssh has another parent, and a second search would miss it."""
    others = programs_under(process.pid)
    send_each([process.pid, *others], signal.SIGTERM)
    deadline = time.monotonic() + STOP_GRACE_SECONDS
    with contextlib.suppress(subprocess.TimeoutExpired):
        process.wait(timeout=STOP_GRACE_SECONDS)
    while time.monotonic() < deadline and any(is_running(pid) for pid in others):
        time.sleep(STOP_POLL_SECONDS)
    send_each([pid for pid in others if is_running(pid)], signal.SIGKILL)
    if process.poll() is None:
        process.kill()


def programs_under(parent: int) -> list[int]:
    """Every program under the parent, as ps names each program's parent; none when ps cannot say."""
    try:
        table = subprocess.run(["ps", "-eo", "pid=,ppid="], capture_output=True, encoding="utf-8", check=True)
    except (OSError, subprocess.CalledProcessError):
        return []
    children: dict[int, list[int]] = {}
    for line in table.stdout.splitlines():
        fields = line.split()
        if len(fields) == 2:
            children.setdefault(int(fields[1]), []).append(int(fields[0]))
    found: list[int] = []
    waiting = [parent]
    while waiting:
        for child in children.get(waiting.pop(), []):
            found.append(child)
            waiting.append(child)
    return found


def send_each(pids: list[int], signal_number: int) -> None:
    for pid in pids:
        with contextlib.suppress(ProcessLookupError, PermissionError):
            os.kill(pid, signal_number)


def is_running(pid: int) -> bool:
    """A number taken since by another user's program counts as ended."""
    try:
        os.kill(pid, 0)
    except (ProcessLookupError, PermissionError):
        return False
    return True


def duration_text(seconds: float) -> str:
    """Such as "10 minutes", "1 minute" or "0.5 seconds"."""
    if seconds >= SECONDS_IN_A_MINUTE and seconds % SECONDS_IN_A_MINUTE == 0:
        minutes = int(seconds // SECONDS_IN_A_MINUTE)
        return "1 minute" if minutes == 1 else f"{minutes} minutes"
    return "1 second" if seconds == 1 else f"{seconds:g} seconds"


# --- The project's own steps --------------------------------------------------------------


class StepsRun:
    """How the project's steps went: none, ran or failed, with why they failed, and the last lines they wrote
    when the script kept them."""

    def __init__(self, state: str, failure: Optional[str] = None, output: Optional[str] = None) -> None:
        self.state = state
        self.failure = failure
        self.last_lines = None if output is None else "\n".join(output.splitlines()[-SHOWN_STEPS_LINES:])

    def answer(self) -> dict:
        kept = {} if self.last_lines is None else {"stepsOutput": self.last_lines}
        return {"steps": self.state, **kept}

    def lines(self) -> list[str]:
        return [] if self.failure is None else [self.failure]


NO_STEPS = StepsRun("none")
STEPS_RAN = StepsRun("ran")


class ProjectSteps:
    """The project's own steps, .agents-portal/worktree-steps.sh of the worktree, run there with bash."""

    def __init__(self, folder: str) -> None:
        self.folder = folder

    def run_at_the_terminal(self) -> StepsRun:
        return self.run(AT_THE_TERMINAL)

    def run_kept(self) -> StepsRun:
        """Their standard and error output kept together, in the order written."""
        return self.run(KEPT_TOGETHER)

    def run(self, streams: dict) -> StepsRun:
        if not (Path(self.folder) / STEPS_FILE).is_file():
            return NO_STEPS
        limit = seconds_set_in(STEPS_LIMIT_VARIABLE, STEPS_LIMIT_SECONDS)
        try:
            completed = Program(["bash", STEPS_FILE.as_posix()], self.folder).run_within(limit, streams)
        except OSError as error:
            return StepsRun("failed", f"Its steps failed: they could not be started: {error}.", str(error))
        except StoppedAtLimit as stopped:
            stopped_line = f"Its steps failed: they were stopped after {duration_text(limit)}."
            return StepsRun("failed", stopped_line, stopped.output)
        if completed.returncode != 0:
            ended_line = f"Its steps failed: they ended with {completed.returncode}."
            return StepsRun("failed", ended_line, completed.stdout)
        return STEPS_RAN


# --- The lock and the request -------------------------------------------------------------


class ChangeLock:
    """The lock a change holds alone for its whole run. It goes with its process, so a run cut short holds
    nothing."""

    def __init__(self, own_folder: Path) -> None:
        self.path = own_folder / LOCK_FILE_NAME
        self.file = None

    def __enter__(self) -> ChangeLock:
        """Tried without waiting, again and again, so that a list that holds it for a moment goes by."""
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.file = open(self.path, "a")
        deadline = time.monotonic() + LOCK_WAIT_SECONDS
        while not self.is_taken_now():
            if time.monotonic() >= deadline:
                self.file.close()
                raise Refusal("Another worktree of this clone is being changed.")
            time.sleep(LOCK_TRY_EVERY_SECONDS)
        return self

    def is_taken_now(self) -> bool:
        try:
            fcntl.flock(self.file, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return False
        return True

    def __exit__(self, *_exception) -> None:
        self.file.close()


CHANGE_FLAGS = ("--json", "--undo-conflict", "--asked")


class ChangeRequest:
    """A run of make, bring-up-to-date or remove: the name, and the options it was given."""

    def __init__(self, command: str, name: str, flags: set, session: Optional[int]) -> None:
        self.command = command
        self.name = name
        self.as_json = "--json" in flags
        self.undo_conflict = "--undo-conflict" in flags
        self.asked = "--asked" in flags
        self.session = session

    @classmethod
    def read(cls, command: str, arguments: list[str]) -> Optional[ChangeRequest]:
        """NAME first, then each option once, in any order. None for anything else, which gets the usage."""
        if not arguments:
            return None
        name, options = arguments[0], list(arguments[1:])
        flags: set = set()
        session = None
        while options:
            option = options.pop(0)
            if option in CHANGE_FLAGS and option not in flags:
                flags.add(option)
            elif option == "--session" and session is None and options and SESSION_NUMBER.fullmatch(options[0]):
                session = int(options.pop(0))
            else:
                return None
        return cls(command, name, flags, session)


# --- The portal, from the terminal ----------------------------------------------------------


class TerminalPortal:
    """The portal as a run from the terminal reaches it: it says which sessions work in a worktree, and records
    what the run did. Neither stops the run when the portal fails."""

    def __init__(self, registration: Registration, session: Optional[int]) -> None:
        self.registration = registration
        self.session = session

    def refuse_when_at_work(self, folder: str) -> None:
        try:
            status, text = get(self.address("sessions"), portal_wait_seconds(PORTAL_WAIT_SECONDS))
        except NotAnswered:
            say(f"The portal did not answer: {AT_WORK_NOT_SEEN}")
            return
        sessions = sessions_in(text) if status == ANSWERED else None
        if sessions is None:
            line = refusal_in(text).rstrip(".")
            say(f"The portal refused to say which sessions work there: {line}. {capitalized(AT_WORK_NOT_SEEN)}")
            return
        at_work = [session for session in sessions if works_in(session, folder)]
        if at_work:
            raise Refusal(at_work_line(at_work))

    def report(self, change: dict) -> None:
        body = change if self.session is None else {**change, "session": self.session}
        try:
            status, text = post(self.address("worktrees/reports"), body, portal_wait_seconds(PORTAL_WAIT_SECONDS))
        except NotAnswered:
            say("The portal did not answer: the record lacks this change.")
            return
        if status != ANSWERED:
            say(f"The portal refused the report: {refusal_in(text)}")

    def address(self, path: str) -> str:
        return f"{self.registration.api}/projects/{self.registration.project}/{path}"


class PortalNotAsked:
    """With --asked, as the portal runs the script, or with no registration: nothing is asked or reported."""

    def refuse_when_at_work(self, folder: str) -> None:
        pass

    def report(self, change: dict) -> None:
        pass


def portal_for(request: ChangeRequest):
    """The registration is read at the top of the folder the run started in."""
    if request.asked:
        return PortalNotAsked()
    top = top_folder(Git(os.getcwd()))
    try:
        registration = Registration.from_mcp_file(top)
    except Refusal:
        say(
            f"No registration of the portal in {top}: a session at work there is not seen, "
            "and the record will lack this change."
        )
        return PortalNotAsked()
    return TerminalPortal(registration, request.session)


def sessions_in(text: str) -> Optional[list[dict]]:
    with contextlib.suppress(ValueError, KeyError, TypeError):
        sessions = json.loads(text)["sessions"]
        if isinstance(sessions, list) and all(isinstance(session, dict) for session in sessions):
            return sessions
    return None


def works_in(session: dict, folder: str) -> bool:
    """A live session whose folder, with every symbolic link followed where it is there, is the worktree's."""
    given = session.get("folder")
    return session.get("state") == "live" and isinstance(given, str) and real_or_given(given) == folder


def real_or_given(folder: str) -> str:
    return os.path.realpath(folder) if os.path.exists(folder) else folder


def at_work_line(sessions: list[dict]) -> str:
    """Such as: Session 62 "rebased commits design" and session 64 "public site page" work here."""
    ordered = sorted(sessions, key=lambda session: session["number"])
    named = list_text([session_text(session["number"], session.get("name")) for session in ordered])
    verb = "works" if len(ordered) == 1 else "work"
    return f"{capitalized(named)} {verb} here."


def capitalized(text: str) -> str:
    return text[:1].upper() + text[1:]


def session_text(number: int, name: Optional[str]) -> str:
    """As the pages write a session: session 37 "telegram answers", or session 37 with no name."""
    return f"session {number}" if name is None else f'session {number} "{name}"'


def list_text(parts: list[str]) -> str:
    """Such as "a", "a and b", or "a, b and c"."""
    if len(parts) < 2:
        return "".join(parts)
    return f"{', '.join(parts[:-1])} and {parts[-1]}"


def say(line: str) -> None:
    print(line, file=sys.stderr)


# --- make, bring-up-to-date and remove ------------------------------------------------------


class Answer:
    """What a run that succeeded writes: one JSON text with --json, and lines for a human without."""

    def __init__(self, written: dict, lines: list[str]) -> None:
        self.written = written
        self.lines = lines


class StoppedAtConflict(Refusal):
    """A rebase left at a conflict, for the human to settle there. From the terminal, what the run did is written
    before the line, and what to do next after it."""

    def __init__(self, line: str, done: Optional[list[str]] = None, then: Optional[list[str]] = None) -> None:
        super().__init__(line)
        self.done = done or []
        self.then = then or []


class Conflict(Exception):
    """A rebase that met a conflict, with the files in conflict."""

    def __init__(self, files: list[str]) -> None:
        super().__init__(files_text(files))
        self.files = files


def files_text(files: list[str]) -> str:
    """One after another with ", ", the first 10 alone and then how many more."""
    shown = ", ".join(files[:SHOWN_CONFLICTS])
    more = len(files) - SHOWN_CONFLICTS
    return shown if more <= 0 else f"{shown} and {more:,} more"


class Finish:
    """What follows a rebase: the settings file copied, the steps run, and the warning of a missing
    registration."""

    def __init__(self, steps: StepsRun, warning: Optional[str]) -> None:
        self.steps = steps
        self.warning = warning

    def answer(self) -> dict:
        warned = {} if self.warning is None else {"warning": self.warning}
        return {**self.steps.answer(), **warned}

    def lines(self) -> list[str]:
        return [*self.steps.lines(), *([] if self.warning is None else [self.warning])]


class WorktreeChange:
    """A run that changes the worktree NAME of the clone, under the clone's lock. What git does to the clone runs
    in the main folder, whatever folder the run started in; the rebase runs in the worktree."""

    def __init__(self, clone: Clone, request: ChangeRequest) -> None:
        self.clone = clone
        self.request = request
        self.name = request.name
        self.main_branch = clone.main_branch
        self.folder = clone.folder_of(request.name)

    def check_name(self) -> None:
        """The first rows of the rules of a refusal, before the name is used as a folder."""
        refuse_with(self.main_branch.refusal())
        if not NAME.fullmatch(self.name) or self.name == self.main_branch.last_part():
            raise Refusal(NOT_A_NAME_LINE)

    def worktree_of_name(self, action: str) -> Optional[Worktree]:
        listed = self.clone.listed_at(self.folder)
        if listed is None:
            return None
        worktree = Worktree(self.clone, listed)
        refuse_with(worktree.refusal(action, self.main_branch))
        return worktree

    def fetch(self) -> None:
        """The main branch's remote, when it is on one. A fetch that fails ends the run, with nothing changed."""
        remote = self.main_branch.remote
        if remote is None:
            return
        limit = seconds_set_in(FETCH_LIMIT_VARIABLE, FETCH_LIMIT_SECONDS)
        try:
            self.clone.main_git.run_within(limit, "fetch", remote)
        except StoppedAtLimit:
            raise GitFailed(f"The fetch of {remote} was not done after {duration_text(limit)}, and was stopped.")

    def rebase(self) -> None:
        """A rebase that ends with a rebase under way met a conflict; one that ends otherwise failed."""
        git = Git(self.folder)
        completed = git.completed("rebase", self.main_branch.ref)
        if completed.returncode == 0:
            return
        if not is_rebase_under_way(git_folder_of(git)):
            raise failure_of(("rebase",), completed)
        files = git.run("diff", "--name-only", "--diff-filter=U", "-z").split("\0")
        raise Conflict([file for file in files if file])

    def abort_rebase(self) -> None:
        Git(self.folder).run("rebase", "--abort")

    def conflict_line(self, conflict: Conflict, ending: str) -> str:
        return f"The branch {self.name} does not fit on {self.main_branch.name}, in {conflict}. {ending}"

    def stopped_at(self, conflict: Conflict, done: Optional[list[str]] = None) -> StoppedAtConflict:
        ending = "Settle it there with git rebase --continue, or undo it with git rebase --abort."
        then = None if done is None else [THEN_BRING_UP_TO_DATE]
        return StoppedAtConflict(self.conflict_line(conflict, ending), done, then)

    def finish(self) -> Finish:
        git_folder = git_folder_of(Git(self.folder))
        SettingsCopy(self.clone.main_folder, self.folder, git_folder).copy_when_missing()
        steps = ProjectSteps(self.folder)
        ran = steps.run_kept() if self.request.as_json else steps.run_at_the_terminal()
        return Finish(ran, None if has_registration(self.folder) else NO_REGISTRATION_WARNING)

    def worktree_now(self) -> dict:
        """The worktree as list has it after the run. Not the clone: the run's own lock would read as a change."""
        listed = self.clone.list_again(self.folder)
        if listed is None:
            raise GitFailed(f"git no longer lists the worktree at {self.folder}.")
        return Worktree(self.clone, listed).answer(self.main_branch)

    def branch_commit(self) -> str:
        return self.clone.main_git.run("rev-parse", "--verify", f"refs/heads/{self.name}").strip()

    def named(self) -> dict:
        """The rules of a refusal make the branch the name."""
        return {"name": self.name, "branch": self.name}


class Make(WorktreeChange):
    def run(self) -> Answer:
        self.check_name()
        self.check_making_cut_short()
        self.check_room()
        portal = portal_for(self.request)
        self.fetch()
        self.make_worktree()
        try:
            self.rebase()
        except Conflict as conflict:
            raise self.settled(conflict, portal) from None
        finish = self.finish()
        worktree = self.worktree_now()
        self.report(portal, worktree["head"], finish.steps)
        lines = [*self.made_lines(worktree["head"]), *finish.lines()]
        return Answer({"worktree": worktree, **finish.answer()}, lines)

    def check_making_cut_short(self) -> None:
        """A making killed during git worktree add left its worktree locked; any other left nothing to keep."""
        making = self.clone.making_file(self.name)
        if not making.exists():
            return
        listed = self.clone.listed_at(self.folder)
        if listed is not None and listed.is_locked_while_making():
            raise Refusal(making_cut_short_line(self.name, self.folder))
        making.unlink()

    def check_room(self) -> None:
        listed = self.clone.listed_at(self.folder)
        if listed is not None and not Path(self.folder).is_dir():
            raise Refusal(f"The worktree {self.name} is there, with its folder gone: remove it first.")
        if os.path.lexists(self.folder):
            raise Refusal(f"{self.folder} is there already.")
        user = self.clone.worktree_on(self.name)
        if user is not None:
            raise Refusal(f"The branch {self.name} is in use by the worktree at {user.folder}.")

    def make_worktree(self) -> None:
        """On a new branch that starts at the main branch and follows it, or on the branch of the name that is
        there already. NAME.making stands while git makes it."""
        making = self.clone.making_file(self.name)
        making.write_text("", encoding="utf-8")
        if self.clone.is_branch_there(self.name):
            self.clone.main_git.run("worktree", "add", self.folder, self.name)
        else:
            starting_point = self.main_branch.name
            self.clone.main_git.run("worktree", "add", "--track", "-b", self.name, self.folder, starting_point)
        making.unlink()

    def settled(self, conflict: Conflict, portal) -> Refusal:
        """Undone, as the portal asks; otherwise made, and stopped at the conflict for the human."""
        if self.request.undo_conflict:
            self.abort_rebase()
            self.clone.main_git.run("worktree", "remove", self.folder)
            return Refusal(self.conflict_line(conflict, "Make it at the terminal to settle the conflict there."))
        head = short_commit(self.branch_commit())
        self.report(portal, head, NO_STEPS)
        return self.stopped_at(conflict, self.made_lines(head))

    def report(self, portal, head: str, steps: StepsRun) -> None:
        portal.report({"what": "made", **self.named(), "folder": self.folder, "head": head, "steps": steps.state})

    def made_lines(self, head: str) -> list[str]:
        return [
            f"OK: the worktree {self.name} is made at {self.folder}, on its branch {self.name} at {head}.",
            f"Start a session there with: cd {shell_quoted(self.folder)} && claude",
        ]


class BringUpToDate(WorktreeChange):
    def run(self) -> Answer:
        self.check_name()
        worktree = self.worktree_of_name(BRINGING_UP_TO_DATE)
        if worktree is None:
            raise Refusal(f"There is no worktree {self.name}.")
        portal = portal_for(self.request)
        portal.refuse_when_at_work(self.folder)
        self.fetch()
        try:
            self.rebase()
        except Conflict as conflict:
            raise self.settled(conflict) from None
        finish = self.finish()
        now = self.worktree_now()
        moved = {"from": short_commit(worktree.commit), "to": now["head"]}
        portal.report({"what": "brought-up-to-date", **self.named(), **moved, "steps": finish.steps.state})
        lines = [self.done_line(moved), *finish.lines()]
        return Answer({"worktree": now, **moved, **finish.answer()}, lines)

    def settled(self, conflict: Conflict) -> Refusal:
        """Undone, as the portal asks; otherwise stopped at the conflict for the human. Nothing is reported."""
        if not self.request.undo_conflict:
            return self.stopped_at(conflict)
        self.abort_rebase()
        ending = "Bring it up to date at the terminal to settle the conflict there."
        return Refusal(self.conflict_line(conflict, ending))

    def done_line(self, moved: dict) -> str:
        if moved["from"] == moved["to"]:
            return f"OK: the worktree {self.name} was up to date already, at {moved['to']}."
        return f"OK: the worktree {self.name} is brought up to date, from {moved['from']} to {moved['to']}."


class Remove(WorktreeChange):
    def run(self) -> Answer:
        self.check_name()
        worktree = self.worktree_of_name(REMOVING)
        if worktree is None:
            return self.remove_branch_alone()
        portal = portal_for(self.request)
        portal.refuse_when_at_work(self.folder)
        warning = self.remove_worktree(worktree)
        self.clone.main_git.run("branch", "-D", self.name)
        removed = {**self.named(), "head": short_commit(worktree.commit)}
        portal.report({"what": "removed", **removed})
        warned = {} if warning is None else {"warning": warning}
        lines = [f"OK: the worktree {self.name} and its branch are removed.", *warned.values()]
        return Answer({"removed": removed, **warned}, lines)

    def remove_worktree(self, worktree: Worktree) -> Optional[str]:
        """With no --force. A worktree git forgot, though it could not delete its whole folder, is removed, with a
        warning; one git kept gets its settings file back."""
        contents = worktree.contents
        if contents is not None and contents.status.holds_settings_copy:
            contents.settings.delete()
        try:
            self.clone.main_git.run("worktree", "remove", self.folder)
        except GitFailed as failure:
            if self.clone.list_again(self.folder) is not None:
                if contents is not None:
                    contents.settings.copy_when_missing()
                raise
            return f"Git could not delete all of {self.folder}: {failure.git_line}. Delete what is left by hand."
        return None

    def remove_branch_alone(self) -> Answer:
        """A branch that no worktree is on, such as a removal cut short leaves: only its commits are checked."""
        if not self.clone.is_branch_there(self.name):
            raise Refusal(f"There is no worktree {self.name}.")
        user = self.clone.worktree_on(self.name)
        if user is not None:
            raise Refusal(
                f"The branch {self.name} is in use by the worktree at {user.folder}, which is not changed."
            )
        commit = self.branch_commit()
        refuse_with(self.commits_refusal(commit))
        portal = portal_for(self.request)
        self.clone.main_git.run("branch", "-D", self.name)
        removed = {**self.named(), "head": short_commit(commit)}
        portal.report({"what": "removed", **removed})
        return Answer({"removed": removed}, [f"OK: the branch {self.name} is removed. It had no worktree."])

    def commits_refusal(self, commit: str) -> Optional[str]:
        not_pushed = count_from(self.clone.git, commit, "--remotes")
        count = commits_a_removal_loses(self.clone, commit, not_pushed)
        return None if count == 0 else not_pushed_line(count, self.name)


CHANGES = {"make": Make, "bring-up-to-date": BringUpToDate, "remove": Remove}


def refuse_with(line: Optional[str]) -> None:
    if line is not None:
        raise Refusal(line)


def git_folder_of(git: Git) -> Path:
    return Path(git.run("rev-parse", "--absolute-git-dir").strip())


def has_registration(folder: str) -> bool:
    try:
        Registration.from_mcp_file(Path(folder))
    except Refusal:
        return False
    return True


def shell_quoted(text: str) -> str:
    """As startCommand quotes a folder: bare only with letters, digits, /, ., _ and -, where shlex.quote leaves
    more bare, and otherwise between single quotes, with each ' written '\\''."""
    if SAFE_IN_A_WORD.fullmatch(text):
        return text
    return "'" + text.replace("'", "'\\''") + "'"


# --- The commands ------------------------------------------------------------


def main(arguments: list[str]) -> int:
    command, options = (arguments[0], arguments[1:]) if arguments else ("", [])
    if command == "list" and options in ([], ["--json"]):
        return run_listing(options == ["--json"])
    if command == "install" and options == []:
        return run_install(None)
    if command == "install" and len(options) == 2 and options[0] == "--main-branch":
        return run_install(options[1])
    request = ChangeRequest.read(command, options) if command in CHANGES else None
    if request is not None:
        return run_change(request)
    print(USAGE, file=sys.stderr)
    return USAGE_EXIT


def run_listing(as_json: bool) -> int:
    """With --json a refusal is a JSON text on the standard output; without, a line on the error output.

    A failure of git writes nothing on the standard output, so the portal reads it as a failure.
    """
    try:
        list_worktrees(as_json)
    except Refusal as refusal:
        write_refusal(str(refusal), as_json)
        return REFUSED_EXIT
    except (GitFailed, OSError) as error:
        say(one_line(str(error)))
        return REFUSED_EXIT
    return 0


def run_change(request: ChangeRequest) -> int:
    """The usage and the clone's own refusals come before the lock. The clone is read under it, so that a run
    that waited judges every rule against what the run it waited on left."""
    try:
        with ChangeLock(Clone.own_folder_here()):
            answer = CHANGES[request.command](Clone.here(), request).run()
    except StoppedAtConflict as stop:
        write_stop(stop, request.as_json)
        return REFUSED_EXIT
    except Refusal as refusal:
        write_refusal(str(refusal), request.as_json)
        return REFUSED_EXIT
    except (GitFailed, OSError) as error:
        say(one_line(str(error)))
        return REFUSED_EXIT
    print(json.dumps(answer.written) if request.as_json else "\n".join(answer.lines))
    return 0


def write_refusal(line: str, as_json: bool) -> None:
    """With --json a JSON text on the standard output; without, a line on the error output."""
    if as_json:
        print(json.dumps({"refusal": line}))
    else:
        say(line)


def write_stop(stop: StoppedAtConflict, as_json: bool) -> None:
    """From the terminal, what the run did goes before the line, and what to do next after it."""
    if as_json:
        write_refusal(str(stop), as_json)
        return
    for line in stop.done:
        print(line, flush=True)
    for line in [str(stop), *stop.then]:
        say(line)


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
