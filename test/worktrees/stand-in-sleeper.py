"""Stands in for the worktree script: starts a program of its own, writes its
process id to the file sleeper-pid of the folder it runs in, and sleeps long
past any limit a test sets."""

import subprocess
import time
from pathlib import Path

SLEEP_SECONDS = 30

sleeper = subprocess.Popen(["sleep", str(SLEEP_SECONDS)])
Path("sleeper-pid").write_text(str(sleeper.pid), encoding="utf-8")
time.sleep(SLEEP_SECONDS)
