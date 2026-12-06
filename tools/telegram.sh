#!/usr/bin/env bash
# Connects the portal to a Telegram bot, says to which, or disconnects it.
#
# Usage: bash tools/telegram.sh connect|status|disconnect
#
# - Hands on the command's name and nothing else: Node asks for the bot's key
#   on the terminal, so that it never passes through an argument or the
#   environment.
# - Loads nvm first, because a shell that has not loaded it finds the system's
#   Node, which cannot run the portal's code.

set -eo pipefail

usage="Usage: bash tools/telegram.sh connect|status|disconnect"
if [ "$#" -ne 1 ]; then
	echo "$usage" >&2
	exit 1
fi
case "$1" in
connect | status | disconnect) ;;
*)
	echo "$usage" >&2
	exit 1
	;;
esac

NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
export NVM_DIR

cd "$(dirname "$0")/.."

# A worktree has no record of its own, so the connection's file would sit
# beside an empty record that no portal reads.
git_dir="$(git rev-parse --absolute-git-dir 2>/dev/null || true)"
common_dir="$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null || true)"
if [ "$git_dir" != "$common_dir" ] && [ -z "${DATABASE_FILE:-}" ]; then
	echo "FAILED: this folder is a worktree, and the record is in the main folder; run this in $(dirname "$common_dir")" >&2
	exit 1
fi

# shellcheck disable=SC1091
. "$NVM_DIR/nvm.sh" || { echo "FAILED: could not load nvm from $NVM_DIR" >&2; exit 1; }
nvm use >/dev/null || { echo "FAILED: nvm has no Node $(cat .nvmrc); run tools/install-node.sh" >&2; exit 1; }

exec node src/telegram/telegram-command.ts "$1"
