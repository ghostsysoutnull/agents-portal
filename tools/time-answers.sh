#!/usr/bin/env bash
# Usage: bash tools/time-answers.sh <record.sqlite> <size> [--save <dir>] [--new-report] [--project AP] [--item AP-33]
#
# Times the portal's answers on a copy of a record, grown to a size.
#
# - Never touches the record it is given, and never the portal on port 4270: it
#   starts a second portal on a free port, on a copy, and stops it at the end. A third,
#   its clock at the copy's last event, answers the timeline, whose windows are empty
#   an hour later.
# - Prints the first answer's time after the start, the middle time of five for
#   each answer, and the memory the portal takes after the start, after the first
#   answer and after the last. Stops and cleans up on Ctrl-C too.
# - --save saves each answer, to compare two runs byte for byte. --new-report
#   records one report before each time an answer is asked, and not with --save.
# - Loads nvm first, because a shell that has not loaded it finds the system's Node.

set -eo pipefail

NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
export NVM_DIR

cd "$(dirname "$0")/.."

# shellcheck disable=SC1091
. "$NVM_DIR/nvm.sh" || { echo "FAILED: could not load nvm from $NVM_DIR" >&2; exit 1; }
nvm use >/dev/null || { echo "FAILED: nvm has no Node $(cat .nvmrc); run tools/install-node.sh" >&2; exit 1; }

exec node tools/time-answers.ts "$@"
