#!/usr/bin/env bash
# Runs the portal as a service of this user, so that it needs no terminal.
#
# Usage: bash tools/portal-service.sh <command>
#
#   install     Makes the service's folder and the service, moves the record
#               out of the main folder once, starts the portal, and has it
#               start with the session.
#   update      Brings the service's folder to main of origin, and restarts
#               the portal when that changed what it runs. Run it after each
#               push. "update again" tries once more a commit that did not
#               start. The real service's update also runs the worktree
#               script's install in that folder, when its .mcp.json names the
#               service's port.
#   start       Starts it.
#   stop        Stops it. Nothing is lost: the record is a file.
#   restart     Stops and starts it, on the code the service's folder has.
#   status      Says whether it runs, and shows its last lines.
#   logs        Shows what it logs, and follows it until Ctrl+C.
#   uninstall   Stops it and removes the service. Its folder and the record
#               are left as they are.
#
# - Every command works from any folder of the repository.
# - The service is a systemd user service, agents-portal. It runs the code of
#   the service's folder, agents-portal-service beside the main folder, which
#   only ever holds pushed code, on ~/.local/share/agents-portal/portal.sqlite.
# - It lives as long as this machine's Linux session. On WSL that is as long
#   as WSL runs: Windows stops WSL some time after its last terminal closes.
# - A second portal, to try things out, is a second service: give install a
#   name in PORTAL_SERVICE, and PORT and DATABASE_FILE as the portal takes
#   them. It runs the code of the folder install is run in. Pass the same
#   PORTAL_SERVICE to the other commands.
# - PORT given to install sets the port of the real service too, so that a
#   second user of a machine can run one beside a portal that has 4270. The
#   service keeps it in its unit, so with systemd alone: install with no PORT,
#   and every other command, use the port the unit has, or 4270 when it has
#   none. A DATABASE_FILE is refused to the real service.
# - With no systemd for user services, install and update do their work on the
#   service's folder and the record alone; the portal runs in a terminal.

set -eo pipefail

# shellcheck source=tools/portal-places.sh
. "$(dirname "${BASH_SOURCE[0]}")/portal-places.sh"

REAL_SERVICE=agents-portal
SERVICE="${PORTAL_SERVICE:-$REAL_SERVICE}"
REAL_PORT=4270
HIGHEST_PORT=65535
UNIT_DIR="$HOME/.config/systemd/user"
UNIT_FILE="$UNIT_DIR/$SERVICE.service"
# Kept in the repository's common git folder, which every folder of it shares.
STATE_FOLDER="$COMMON_GIT_FOLDER/portal-service"
LOCK_FILE="$STATE_FOLDER/lock"
ANSWERED_FILE="$STATE_FOLDER/$SERVICE.answered"
NOT_STARTED_FILE="$STATE_FOLDER/$SERVICE.not-started"
LOCK_WAIT_SECONDS=180
ANSWER_TRIES=40
ANSWER_PAUSE_SECONDS=0.5
LAST_LINES=15
# The portal runs none of these, so commits that change them alone need no
# restart.
PATHS_NOT_RUN=(':!docs/' ':!test/' ':!.claude/' ':!.agents-portal/' ':!CLAUDE.md')
# Bash ends with these for a program it cannot run, and for one it does not
# find.
CANNOT_RUN_STATUS=126
NOT_FOUND_STATUS=127

is_real_service() {
	[ "$SERVICE" = "$REAL_SERVICE" ]
}

has_systemd() {
	systemctl --user show-environment >/dev/null 2>&1
}

require_systemd() {
	has_systemd ||
		fail "this machine has no systemd for user services; run bash tools/start-portal.sh in a terminal instead"
}

require_installed() {
	[ -f "$UNIT_FILE" ] || fail "the service is not installed; run: bash tools/portal-service.sh install"
}

# PORT, given to install, is the port the service is installed on; else it
# keeps the port it has.
choose_port() {
	PORTAL_PORT="$(port_of_unit)"
	if [ "$1" = install ] && [ -n "${PORT:-}" ]; then
		require_port_number "$PORT"
		PORTAL_PORT="$PORT"
	fi
}

# Written with no leading zero, which bash would read as octal.
require_port_number() {
	[[ "$1" =~ ^[1-9][0-9]{0,4}$ ]] && (("$1" <= HIGHEST_PORT)) ||
		fail "PORT is \"$1\", not a whole number from 1 to $HIGHEST_PORT, so nothing changed; give a port such as PORT=4271"
}

# The port the installed service's portal listens on.
port_of_unit() {
	local port
	port="$(sed -n 's/^Environment=PORT=//p' "$UNIT_FILE" 2>/dev/null)"
	echo "${port:-$REAL_PORT}"
}

is_real_port() {
	[ "$PORTAL_PORT" = "$REAL_PORT" ]
}

folder_of_unit() {
	sed -n 's/^WorkingDirectory=//p' "$UNIT_FILE"
}

# ---------------------------------------------------------------------------
# Whether the portal answers

is_active() {
	systemctl --user is-active --quiet "$SERVICE"
}

# A service stopped with stop is inactive; any other state that is not active
# counts as failed.
is_stopped() {
	[ "$(systemctl --user is-active "$SERVICE" || true)" = inactive ]
}

# With no systemd there is no service, and nothing but a terminal holds a port.
service_is_active() {
	has_systemd && is_active
}

answers_on_port() {
	[ "$(curl --silent --output /dev/null --max-time 1 --write-out '%{http_code}' \
		"http://127.0.0.1:$PORTAL_PORT/api/projects")" = 200 ]
}

# Active at the try and still after the answer, so that a portal that runs in
# a terminal on the same port does not pass for the service.
portal_answers() {
	is_active && answers_on_port && is_active
}

wait_until_it_answers() {
	local try
	for ((try = 0; try < ANSWER_TRIES; try++)); do
		portal_answers && return 0
		sleep "$ANSWER_PAUSE_SECONDS"
	done
	return 1
}

# curl cannot connect when nothing listens, and says so with its status 7.
port_is_taken() {
	local status=0
	curl --silent --output /dev/null --max-time 1 "http://127.0.0.1:$PORTAL_PORT/" || status=$?
	[ "$status" -ne 7 ]
}

# Five failed starts within a minute would refuse the next one, so their
# count is cleared first. $1 is start or restart.
start_and_wait() {
	systemctl --user reset-failed "$SERVICE" 2>/dev/null || true
	systemctl --user "$1" "$SERVICE" && wait_until_it_answers
}

show_last_lines() {
	systemctl --user --no-pager --lines="$LAST_LINES" status "$SERVICE" || true
}

# $1 is start or restart.
say_whether_it_answers() {
	if ! start_and_wait "$1"; then
		show_last_lines
		fail "the portal does not answer on port $PORTAL_PORT; its last lines are above"
	fi
	echo "OK: the portal answers on http://127.0.0.1:$PORTAL_PORT"
}

# The portal then answers on the commit of the service's folder.
restart_service() {
	say_whether_it_answers restart
	record_answered "$(folder_of_unit)"
}

# A service that runs already starts nothing, and keeps nothing.
start_service() {
	if is_active; then
		say_whether_it_answers start
	else
		say_whether_it_answers start
		record_answered "$(folder_of_unit)"
	fi
}

# ---------------------------------------------------------------------------
# What is kept between runs

take_lock() {
	mkdir -p "$STATE_FOLDER"
	exec 9>"$LOCK_FILE"
	flock --wait "$LOCK_WAIT_SECONDS" 9 ||
		fail "another update or install held the lock for 3 minutes, so nothing changed; run this again"
}

kept_commit() {
	[ ! -f "$1" ] || cat "$1"
}

record_answered() {
	if is_worktree_of_this_repository "$1"; then
		git -C "$1" rev-parse HEAD >"$ANSWERED_FILE"
	fi
}

# ---------------------------------------------------------------------------
# install

install() {
	if is_real_service; then
		refuse_data_file
	else
		require_systemd
	fi
	take_lock
	if is_real_service; then
		install_real
	else
		install_second
	fi
}

install_real() {
	refuse_foreign_service_folder
	refuse_record_clash "$OLD_RECORD_FOLDER" "$RECORD_FOLDER"
	refuse_taken_port
	make_service_folder
	if record_needs_moving "$OLD_RECORD_FOLDER" "$RECORD_FOLDER"; then
		stop_for_good
		move_record "$OLD_RECORD_FOLDER" "$RECORD_FOLDER"
	fi
	name_service_folder
	if has_systemd; then
		install_unit "$SERVICE_FOLDER"
	else
		echo "OK: the service's folder holds $(described "$(git -C "$SERVICE_FOLDER" rev-parse HEAD)"); this machine has no systemd for user services, so start the portal in a terminal with: $(real_port_setting)bash tools/start-portal.sh"
	fi
}

# The second portal's recipe without its PORTAL_SERVICE would move the real
# portal to the second one's port.
refuse_data_file() {
	[ -z "${DATABASE_FILE:-}" ] ||
		fail "DATABASE_FILE is set, but the real service keeps the real record, so nothing changed; a second portal needs PORTAL_SERVICE beside PORT and DATABASE_FILE"
}

# What a terminal puts before start-portal.sh to start it on the port chosen.
# With no systemd there is no unit to keep a port in, so it is the PORT given
# to this install, or none.
real_port_setting() {
	if [ -n "${PORT:-}" ] && ! is_real_port; then
		echo "PORT=$PORTAL_PORT "
	fi
}

install_second() {
	[ -n "${PORT:-}" ] && [ -n "${DATABASE_FILE:-}" ] ||
		fail "a second portal needs a PORT and a DATABASE_FILE of its own; give both beside PORTAL_SERVICE=$SERVICE"
	if names_real_record "$DATABASE_FILE"; then
		fail "DATABASE_FILE names the real record; a second portal needs a data file of its own"
	fi
	refuse_taken_port
	install_unit "$CODE_FOLDER"
}

refuse_foreign_service_folder() {
	refuse_link_for_service_folder
	[ -e "$SERVICE_FOLDER" ] || return 0
	is_worktree_of_this_repository "$SERVICE_FOLDER" ||
		fail "$SERVICE_FOLDER is not a worktree of this repository; it is left as it is"
	refuse_service_folder_on_branch
}

# A session may build on a branch. A folder in the middle of a rebase has no
# branch, and is not refused.
refuse_service_folder_on_branch() {
	local branch
	branch="$(git -C "$SERVICE_FOLDER" symbolic-ref --quiet --short HEAD)" || return 0
	fail "$SERVICE_FOLDER is on the branch $branch, so a session may build there; the service's folder has no branch, and it is left as it is: move it away, then run bash tools/portal-service.sh install"
}

# A link could lead to a folder where a session builds.
refuse_link_for_service_folder() {
	[ ! -L "$SERVICE_FOLDER" ] ||
		fail "$SERVICE_FOLDER is a symbolic link, not a folder of its own; it is left as it is"
}

refuse_taken_port() {
	if ! service_holds_port && port_is_taken; then
		fail "port $PORTAL_PORT is taken, most likely by a portal in a terminal; stop that one with Ctrl+C and run this again"
	fi
}

# A service that moves to another port does not hold the new one.
service_holds_port() {
	service_is_active && [ "$PORTAL_PORT" = "$(port_of_unit)" ]
}

# The portal still runs while its folder is made.
make_service_folder() {
	if [ ! -e "$SERVICE_FOLDER" ]; then
		fetch_origin
		# Forgets a worktree whose folder was deleted by hand.
		git -C "$MAIN_FOLDER" worktree prune
		git -C "$MAIN_FOLDER" worktree add --quiet --detach "$SERVICE_FOLDER" origin/main
	fi
	install_dependencies "$SERVICE_FOLDER" ||
		fail "the dependencies could not be installed in $SERVICE_FOLDER; the service is left as it was"
}

# Both places holding a record, or any file of the same name, is refused
# before anything changes: install never chooses between two records.
refuse_record_clash() {
	local from="$1" to="$2" file
	if [ -e "$from/portal.sqlite" ] && [ -e "$to/portal.sqlite" ]; then
		fail "there are two records, $from/portal.sqlite and $to/portal.sqlite; keep the one that is right, move the other away, and run this again"
	fi
	for file in "$from"/portal.*; do
		if [ -e "$file" ] && [ -e "$to/$(basename "$file")" ]; then
			fail "$file and $to/$(basename "$file") both exist; keep the one that is right, move the other away, and run this again"
		fi
	done
}

record_needs_moving() {
	[ -e "$1/portal.sqlite" ] && [ ! -e "$2/portal.sqlite" ]
}

# Turned off as well as stopped, so that nothing starts it while the record
# is on its way.
stop_for_good() {
	[ -f "$UNIT_FILE" ] && has_systemd || return 0
	systemctl --user disable --now --quiet "$SERVICE" ||
		fail "the service could not be stopped, so the record was not moved"
}

# Moves every portal.* file, the record last, so that install run again after
# a failure moves the rest.
move_record() {
	local from="$1" to="$2" file files moved=()
	mkdir -p "$to" || fail "$to could not be made, so the record was not moved; the service stays stopped and turned off"
	mapfile -t files < <(files_of_record "$from")
	for file in "${files[@]}"; do
		mv -- "$from/$file" "$to/" || fail_to_move "$file" "$from" "$to" "${moved[@]}"
		moved+=("$file")
	done
	echo "OK: moved $(listed "${moved[@]}") from $from to $to"
}

# $4 and after: the files moved before this one.
fail_to_move() {
	local file="$1" from="$2" to="$3" left
	shift 3
	mapfile -t left < <(files_of_record "$from")
	fail "$file could not be moved to $to; moved there: $(listed "$@"); still in $from: $(listed "${left[@]}"). The service stays stopped and turned off: run install again to move the rest"
}

# The names of the record's files in a folder, the record last.
files_of_record() {
	local file
	for file in "$1"/portal.*; do
		[ -e "$file" ] && [ "$(basename "$file")" != portal.sqlite ] && basename "$file"
	done
	[ ! -e "$1/portal.sqlite" ] || echo portal.sqlite
}

listed() {
	local text
	[ "$#" -gt 0 ] || { echo "nothing"; return; }
	text="$(printf '%s, ' "$@")"
	echo "${text%, }"
}

# The portal opens the real record with the code of this folder alone.
name_service_folder() {
	mkdir -p "$RECORD_FOLDER"
	realpath -- "$SERVICE_FOLDER" >"$SERVICE_FOLDER_FILE" ||
		fail "$SERVICE_FOLDER_FILE could not be written, and the portal opens the real record only with it; run install again once it can be"
}

install_unit() {
	write_unit "$1"
	systemctl --user daemon-reload
	systemctl --user enable --quiet "$SERVICE"
	restart_service
	echo "OK: the service is installed, in $UNIT_FILE"
}

# The real service has no record of its own: start-portal.sh names the real
# record. It has no port line on 4270, which the portal listens on with no
# PORT, so that a service installed before ports could be chosen is written as
# it was.
settings_lines() {
	if is_real_service; then
		is_real_port || port_line
	else
		port_line
		echo "Environment=DATABASE_FILE=$(realpath -m -- "$DATABASE_FILE")"
	fi
}

port_line() {
	echo "Environment=PORT=$PORTAL_PORT"
}

write_unit() {
	mkdir -p "$UNIT_DIR"
	cat >"$UNIT_FILE" <<EOF
[Unit]
Description=Agents Portal
# Five failed starts within a minute stop the retries, so that a fault at
# start does not loop for ever.
StartLimitIntervalSec=60
StartLimitBurst=5

[Service]
WorkingDirectory=$1
$(settings_lines)
ExecStart=/usr/bin/env bash $1/tools/start-portal.sh
Restart=on-failure
RestartSec=2

[Install]
WantedBy=default.target
EOF
}

# ---------------------------------------------------------------------------
# update

# $1 is empty, or "again": the commit kept as one that did not start is
# forgotten and tried once more.
update() {
	case "$1" in
	"" | again) ;;
	*) fail "update takes no word but again: $1" ;;
	esac
	if has_systemd; then
		update_service "$1"
	else
		update_folder_alone
	fi
}

update_service() {
	require_installed
	take_lock
	fetch_origin
	require_unit_runs_service_folder
	require_no_tracked_change
	[ "$1" != again ] || rm -f "$NOT_STARTED_FILE"
	local pushed
	pushed="$(git -C "$MAIN_FOLDER" rev-parse origin/main)"
	[ "$(kept_commit "$NOT_STARTED_FILE")" != "$pushed" ] ||
		fail "$(described "$pushed") did not start before, and is not tried twice; push a commit that fixes it, or try it once more with: bash tools/portal-service.sh update again"
	bring_to "$pushed"
}

# Steps 1 and 2 alone: with no systemd there is no service to restart.
update_folder_alone() {
	take_lock
	fetch_origin
	require_service_worktree
	require_no_tracked_change
	local pushed
	pushed="$(git -C "$MAIN_FOLDER" rev-parse origin/main)"
	move_service_folder "$pushed"
	install_dependencies "$SERVICE_FOLDER" ||
		fail "the dependencies of $(described "$pushed") could not be installed in $SERVICE_FOLDER; run this again"
	echo "OK: the service's folder holds $(described "$pushed"); this machine has no systemd for user services, so restart the portal in its terminal, with Ctrl+C and: bash tools/start-portal.sh"
}

require_no_tracked_change() {
	[ -z "$(git -C "$SERVICE_FOLDER" status --porcelain --untracked-files=no)" ] ||
		fail "a tracked file is changed in $SERVICE_FOLDER, so nothing changed; see it with: git -C $SERVICE_FOLDER status"
}

fetch_origin() {
	git -C "$MAIN_FOLDER" fetch --quiet origin ||
		fail "origin is not reached, so nothing changed; run this again when it is"
}

require_unit_runs_service_folder() {
	local folder
	folder="$(folder_of_unit)"
	[ "$folder" = "$SERVICE_FOLDER" ] ||
		fail "the service runs $folder, not the service's folder $SERVICE_FOLDER, so nothing changed; run: bash tools/portal-service.sh install"
	require_service_worktree
}

require_service_worktree() {
	refuse_link_for_service_folder
	[ -e "$SERVICE_FOLDER" ] ||
		fail "there is no service's folder at $SERVICE_FOLDER yet; make it with: bash tools/portal-service.sh install"
	is_worktree_of_this_repository "$SERVICE_FOLDER" ||
		fail "$SERVICE_FOLDER is not a worktree of this repository; it is left as it is"
	refuse_service_folder_on_branch
}

bring_to() {
	local pushed="$1" answered
	answered="$(kept_commit "$ANSWERED_FILE")"
	if is_stopped; then
		bring_while_stopped "$pushed"
	elif is_active && [ -n "$answered" ] && changes_nothing_run "$answered" "$pushed"; then
		bring_without_restart "$pushed" "$answered"
	else
		restart_on "$pushed" "$answered"
	fi
}

# A service stopped with stop is left stopped, so that a portal that runs in a
# terminal meanwhile is left alone.
bring_while_stopped() {
	move_service_folder "$1"
	install_dependencies "$SERVICE_FOLDER" ||
		fail "the dependencies of $(described "$1") could not be installed in $SERVICE_FOLDER, and the service is stopped; run this again"
	install_worktree_script
	echo "OK: the service's folder holds $(described "$1"); the service is stopped, and the portal runs it once it is started with: bash tools/portal-service.sh start"
}

# The portal, answering on $2, runs all that $1 holds already.
bring_without_restart() {
	local pushed="$1" answered="$2"
	move_service_folder "$pushed"
	install_dependencies "$SERVICE_FOLDER" ||
		fail "the dependencies of $(described "$pushed") could not be installed in $SERVICE_FOLDER, and nothing was restarted; $(whether_it_answers); run this again"
	echo "$pushed" >"$ANSWERED_FILE"
	install_worktree_script
	if [ "$pushed" = "$answered" ]; then
		echo "OK: the service's folder holds $(described "$pushed") already, and the portal runs it; it was not restarted"
	else
		echo "OK: the service's folder holds $(described "$pushed"); the portal was not restarted, as the new commits change only docs/, test/, .claude/, .agents-portal/ or CLAUDE.md"
	fi
}

changes_nothing_run() {
	git -C "$MAIN_FOLDER" diff --quiet "$1" "$2" -- . "${PATHS_NOT_RUN[@]}"
}

move_service_folder() {
	git -C "$SERVICE_FOLDER" checkout --quiet --detach "$1"
}

described() {
	git -C "$MAIN_FOLDER" log -1 --format='%h "%s"' "$1"
}

restart_on() {
	local pushed="$1" answered="$2"
	move_service_folder "$pushed"
	# Not kept as a commit that did not start: it can be the network, and the
	# next update tries the commit again.
	install_dependencies "$SERVICE_FOLDER" ||
		roll_back "the dependencies of $(described "$pushed") could not be installed" "$answered"
	if ! start_and_wait restart; then
		echo "$pushed" >"$NOT_STARTED_FILE"
		show_last_lines
		roll_back "$(described "$pushed") did not start" "$answered"
	fi
	echo "$pushed" >"$ANSWERED_FILE"
	install_worktree_script
	echo "OK: the service's folder holds $(described "$pushed"); the portal was restarted and answers on http://127.0.0.1:$PORTAL_PORT"
}

# Ends with FAILED. $1 says what failed.
roll_back() {
	local failure="$1" answered="$2"
	[ -n "$answered" ] ||
		fail "$failure, and the portal answered on no commit before it to go back to; $(whether_it_answers)"
	move_service_folder "$answered"
	install_dependencies "$SERVICE_FOLDER" ||
		fail "$failure, and the dependencies of $(described "$answered") could not be installed either, so the portal was not restarted on it; $(whether_it_answers)"
	if ! start_and_wait restart; then
		show_last_lines
		fail "$failure, and the portal does not answer on $(described "$answered") either; the portal is down"
	fi
	fail "$failure; the service's folder is back at $(described "$answered"), and the portal answers again on it"
}

# Asks the portal once.
whether_it_answers() {
	if portal_answers; then
		echo "the portal still answers"
	else
		echo "the portal does not answer"
	fi
}

# install makes this clone known to the portal that the service's folder's
# .mcp.json names. Git tracks that file, and it names port 4270 in every copy
# of this repository, so install runs only for the real service on that port.
# What it writes comes before update's own last line, which the operator reads.
install_worktree_script() {
	is_real_service || return 0
	local registered_port
	registered_port="$(port_of_registration)"
	if [ -z "$registered_port" ]; then
		echo "The worktree script was not installed: .mcp.json names no port of the portal."
	elif [ "$registered_port" != "$PORTAL_PORT" ]; then
		echo "The worktree script was not installed: .mcp.json names port $registered_port, and this service answers on $PORTAL_PORT."
	else
		run_worktree_install
	fi
}

port_of_registration() {
	sed -n 's|.*"url": *"http://[^"]*:\([0-9]*\)/mcp/.*|\1|p' "$SERVICE_FOLDER/.mcp.json" 2>/dev/null |
		head -n 1 || true
}

# What install writes, on either of its outputs, goes on the standard output.
# Whatever it ends with, update ends with 0: the portal runs the pushed code all
# the same.
run_worktree_install() {
	local written status=0
	written="$(cd "$SERVICE_FOLDER" &&
		python3 "$SERVICE_FOLDER/templates/worktree-script.py" install 2>&1)" || status=$?
	if [ "$status" -eq "$CANNOT_RUN_STATUS" ] || [ "$status" -eq "$NOT_FOUND_STATUS" ]; then
		echo "The worktree script was not installed: python3 could not be run."
	elif [ -n "$written" ]; then
		echo "$written"
	fi
}

# ---------------------------------------------------------------------------
# uninstall

uninstall() {
	systemctl --user disable --now --quiet "$SERVICE" 2>/dev/null || true
	rm -f "$UNIT_FILE"
	systemctl --user daemon-reload
	echo "OK: the service is removed. Its folder and its record are left as they are."
}

# The comment at the top, up to the first blank line.
usage() {
	sed -n '2,/^$/{/^#/p}' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
}

main() {
	local command="${1:-}"
	choose_port "$command"
	case "$command" in
	install)
		install
		;;
	update)
		update "${2:-}"
		;;
	uninstall)
		require_systemd
		uninstall
		;;
	start | restart)
		require_systemd
		require_installed
		"${command}_service"
		;;
	stop)
		require_systemd
		require_installed
		systemctl --user stop "$SERVICE"
		echo "OK: the portal is stopped."
		;;
	status)
		require_systemd
		require_installed
		show_last_lines
		;;
	logs)
		require_systemd
		require_installed
		exec journalctl --user --unit "$SERVICE" --lines=50 --follow --output=cat
		;;
	*)
		usage
		[ -z "$command" ] || fail "unknown command: $command"
		;;
	esac
}

# Its test sources it, to move a record between two folders of its own.
if [ "${BASH_SOURCE[0]}" = "$0" ]; then
	main "$@"
fi
