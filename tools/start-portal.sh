#!/usr/bin/env bash
# Starts the portal on http://127.0.0.1:4270, or the port PORT names, and keeps
# it in this terminal.
#
# Usage: bash tools/start-portal.sh
#
# - With no DATABASE_FILE, it runs the code of the service's folder on the real
#   record, ~/.local/share/agents-portal/portal.sqlite, from whichever folder
#   of the repository it is called.
# - With DATABASE_FILE, it runs the code of this folder on that file: a second
#   portal. The real record is refused outside the service's folder.
# - Stop it with Ctrl+C. Nothing is lost: the record is a file.

set -eo pipefail

# shellcheck source=tools/portal-places.sh
. "$(dirname "$0")/portal-places.sh"

choose_portal_code
cd "$PORTAL_CODE_FOLDER"
use_node
exec npm start
