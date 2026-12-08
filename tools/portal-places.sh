# shellcheck shell=bash
# What the scripts of tools/ know of where the portal's things are: the main
# folder, the service's folder beside it, which only ever holds pushed code,
# and the real record under the home folder. Sourced by them, not run.

fail() {
	echo "FAILED: $1" >&2
	exit 1
}

# The folder of the code of the script that sourced this one.
CODE_FOLDER="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
COMMON_GIT_FOLDER="$(git -C "$CODE_FOLDER" rev-parse --path-format=absolute --git-common-dir)" ||
	fail "$CODE_FOLDER is not in a git repository"
MAIN_FOLDER="$(dirname "$COMMON_GIT_FOLDER")"
SERVICE_FOLDER="$MAIN_FOLDER-service"
OLD_RECORD_FOLDER="$MAIN_FOLDER/data"
# Fixed under the home folder: XDG_DATA_HOME does not move it, so that the
# service and a terminal never disagree on where the real record is.
RECORD_FOLDER="$HOME/.local/share/agents-portal"
REAL_RECORD="$RECORD_FOLDER/portal.sqlite"
# The one folder whose code the portal lets open the real record.
SERVICE_FOLDER_FILE="$RECORD_FOLDER/service-folder"

# Two paths name the same file when the system leads both to it: through
# symbolic links, and through a hard link, which -ef catches.
names_real_record() {
	[ "$(realpath -m -- "$1")" = "$(realpath -m -- "$REAL_RECORD")" ] ||
		[ "$1" -ef "$REAL_RECORD" ]
}

# A symbolic link is none, whatever it leads to.
is_worktree_of_this_repository() {
	local top common
	[ ! -L "$1" ] && [ -e "$1/.git" ] || return 1
	top="$(git -C "$1" rev-parse --show-toplevel 2>/dev/null)" || return 1
	common="$(git -C "$1" rev-parse --path-format=absolute --git-common-dir)" || return 1
	[ "$top" = "$(realpath -- "$1")" ] && [ "$common" = "$COMMON_GIT_FOLDER" ]
}

record_still_in_main_folder() {
	[ -e "$OLD_RECORD_FOLDER/portal.sqlite" ] && [ ! -e "$REAL_RECORD" ]
}

# Sets PORTAL_CODE_FOLDER, the folder whose code runs: with no DATABASE_FILE,
# the service's folder on the real record; with one, the caller's own folder
# on that file. The portal's code itself refuses the real record to any folder
# but the one SERVICE_FOLDER_FILE names.
choose_portal_code() {
	if [ -z "${DATABASE_FILE:-}" ]; then
		require_real_portal_ready
		PORTAL_CODE_FOLDER="$SERVICE_FOLDER"
		export DATABASE_FILE="$REAL_RECORD"
	else
		PORTAL_CODE_FOLDER="$CODE_FOLDER"
	fi
}

require_real_portal_ready() {
	is_worktree_of_this_repository "$SERVICE_FOLDER" ||
		fail "there is no service's folder at $SERVICE_FOLDER yet; make it with: bash tools/portal-service.sh install"
	if record_still_in_main_folder; then
		fail "the record is still in $OLD_RECORD_FOLDER; move it with: bash tools/portal-service.sh install"
	fi
}

# Loads nvm and the Node of the current folder's .nvmrc: a shell that has not
# loaded nvm finds the system's Node, which cannot run the portal.
use_node() {
	NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
	export NVM_DIR
	# shellcheck disable=SC1091
	. "$NVM_DIR/nvm.sh" || fail "could not load nvm from $NVM_DIR"
	nvm use >/dev/null || fail "nvm has no Node $(cat .nvmrc); run tools/install-node.sh"
}

# Installs a folder's dependencies again only when their list changed since
# they were last installed whole, and fails when they cannot be.
install_dependencies() {
	local folder="$1"
	local installed="$folder/node_modules/.lock-installed"
	if cmp -s "$folder/package-lock.json" "$installed"; then
		return 0
	fi
	(cd "$folder" && use_node && npm ci --no-audit --no-fund) || return 1
	cp "$folder/package-lock.json" "$installed"
}
