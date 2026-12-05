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

# shellcheck disable=SC1091
. "$NVM_DIR/nvm.sh" || { echo "FAILED: could not load nvm from $NVM_DIR" >&2; exit 1; }
nvm use >/dev/null || { echo "FAILED: nvm has no Node $(cat .nvmrc); run tools/install-node.sh" >&2; exit 1; }

exec npm start
