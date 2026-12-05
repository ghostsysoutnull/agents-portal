#!/usr/bin/env bash
# Starts the portal on http://127.0.0.1:4270 and keeps it in this terminal.
#
# Usage: bash tools/start-portal.sh
#
# - Stop it with Ctrl+C. Nothing is lost: the record is in data/portal.sqlite.
# - Loads nvm first, because a shell that has not loaded it finds the system's
#   Node, which cannot run the portal.

set -eo pipefail

NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
export NVM_DIR

cd "$(dirname "$0")/.."

# A worktree has no record of its own: the real portal runs from the main
# folder only. With a data file of its own, a second portal runs anywhere.
git_dir="$(git rev-parse --absolute-git-dir 2>/dev/null || true)"
common_dir="$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null || true)"
if [ "$git_dir" != "$common_dir" ] && [ -z "${DATABASE_FILE:-}" ]; then
	echo "FAILED: this folder is a worktree, and the record is in the main folder; run this in $(dirname "$common_dir")" >&2
	exit 1
fi

# shellcheck disable=SC1091
. "$NVM_DIR/nvm.sh" || { echo "FAILED: could not load nvm from $NVM_DIR" >&2; exit 1; }
nvm use >/dev/null || { echo "FAILED: nvm has no Node $(cat .nvmrc); run tools/install-node.sh" >&2; exit 1; }

exec npm start
