"""Stands in for a worktree script that SIGTERM does not stop: it ignores
SIGTERM, and so does the program it starts, which inherits that. Otherwise as
the sleeper."""

import signal
import runpy
from pathlib import Path

signal.signal(signal.SIGTERM, signal.SIG_IGN)
runpy.run_path(str(Path(__file__).with_name("stand-in-sleeper.py")), run_name="__main__")
