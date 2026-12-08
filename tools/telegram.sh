#!/usr/bin/env bash
# Connects the portal to a Telegram bot, says to which, or disconnects it.
#
# Usage: bash tools/telegram.sh connect|status|disconnect
#
# - Hands on the command's name and nothing else: Node asks for the bot's key
#   on the terminal, so that it never passes through an argument or the
#   environment.
# - With no DATABASE_FILE, it runs the code of the service's folder on the real
#   record, from whichever folder of the repository it is called. With
#   DATABASE_FILE, it runs the code of this folder beside that file.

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

# shellcheck source=tools/portal-places.sh
. "$(dirname "$0")/portal-places.sh"

choose_portal_code
cd "$PORTAL_CODE_FOLDER"
use_node
exec node src/telegram/telegram-command.ts "$1"
