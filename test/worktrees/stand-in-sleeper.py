"""Stands in for the worktree script: starts a program of its own, writes the
id of its own process group to the file group-id and the program's process
id to the file sleeper-pid of the folder it runs in, sleeper-pid last, and
sleeps long past any limit a test sets."""

import os
import subprocess
import time
from pathlib import Path

SLEEP_SECONDS = 30


def write_whole(name: str, text: str) -> None:
    """Under another name first, so that a reader never finds it half written."""
    part = Path(f"{name}.part")
    part.write_text(text, encoding="utf-8")
    part.rename(name)


sleeper = subprocess.Popen(["sleep", str(SLEEP_SECONDS)])
write_whole("group-id", str(os.getpgrp()))
write_whole("sleeper-pid", str(sleeper.pid))
time.sleep(SLEEP_SECONDS)
