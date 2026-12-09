"""Stands in for the worktree script: writes a text that is not JSON, two lines
on its error output, and ends with 3."""

import sys

print("not JSON")
print("a first line", file=sys.stderr)
print("the last line", file=sys.stderr)
sys.exit(3)
