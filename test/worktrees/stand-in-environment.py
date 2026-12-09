"""Stands in for the worktree script: writes the environment it got as JSON."""

import json
import os

print(json.dumps(dict(os.environ)))
