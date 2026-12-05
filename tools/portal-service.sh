#!/usr/bin/env bash
# Runs the portal as a service of this user, so that it needs no terminal.
#
# Usage: bash tools/portal-service.sh <command>
#
#   install     Makes the service, starts it, and has it start with the session.
#   start       Starts it.
#   stop        Stops it. Nothing is lost: the record is in data/portal.sqlite.
#   restart     Stops and starts it. Do this after the code changed.
#   status      Says whether it runs, and shows its last lines.
#   logs        Shows what it logs, and follows it until Ctrl+C.
#   uninstall   Stops it and removes the service. The record is left alone.
#
# - The service is a systemd user service, agents-portal. It runs
#   tools/start-portal.sh, and systemd starts it again when it fails.
# - It lives as long as this machine's Linux session. On WSL that is as long
#   as WSL runs: Windows stops WSL some time after its last terminal closes.
# - To run the portal in a terminal instead, stop the service first: both
#   want port 4270.
# - A second portal, to try things out, is a second service: give install a
#   name in PORTAL_SERVICE, and PORT and DATABASE_FILE as the portal takes
#   them. Pass the same PORTAL_SERVICE to the other commands.

set -eo pipefail

REAL_SERVICE=agents-portal
SERVICE="${PORTAL_SERVICE:-$REAL_SERVICE}"
DEFAULT_PORT=4270
PORT="${PORT:-$DEFAULT_PORT}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
UNIT_DIR="$HOME/.config/systemd/user"
UNIT_FILE="$UNIT_DIR/$SERVICE.service"

fail() {
	echo "FAILED: $1" >&2
	exit 1
}

require_systemd() {
	systemctl --user show-environment >/dev/null 2>&1 ||
		fail "this machine has no systemd for user services; run bash tools/start-portal.sh in a terminal instead"
}

require_installed() {
	[ -f "$UNIT_FILE" ] || fail "the service is not installed; run: bash tools/portal-service.sh install"
}

# A worktree has no record of its own. The real service is installed from the
# main folder only; a second portal, under a name of its own, from anywhere.
refuse_real_service_in_worktree() {
	local git_dir common_dir
	git_dir="$(git -C "$ROOT" rev-parse --absolute-git-dir 2>/dev/null || true)"
	common_dir="$(git -C "$ROOT" rev-parse --path-format=absolute --git-common-dir 2>/dev/null || true)"
	if [ "$git_dir" != "$common_dir" ] && [ "$SERVICE" = "$REAL_SERVICE" ]; then
		fail "this folder is a worktree, and the real service runs the main folder; run this in $(dirname "$common_dir"), or give a second portal a name in PORTAL_SERVICE"
	fi
}

port_is_taken() {
	(exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null
}

# The portal's own settings, when install was given any.
settings_lines() {
	[ "$PORT" = "$DEFAULT_PORT" ] || echo "Environment=PORT=$PORT"
	[ -z "${DATABASE_FILE:-}" ] || echo "Environment=DATABASE_FILE=$DATABASE_FILE"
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
WorkingDirectory=$ROOT
$(settings_lines)
ExecStart=/usr/bin/env bash $ROOT/tools/start-portal.sh
Restart=on-failure
RestartSec=2

[Install]
WantedBy=default.target
EOF
}

wait_until_it_answers() {
	for _ in $(seq 1 20); do
		if port_is_taken; then
			return 0
		fi
		sleep 0.5
	done
	return 1
}

say_whether_it_answers() {
	if wait_until_it_answers; then
		echo "OK: the portal answers on http://127.0.0.1:$PORT"
	else
		systemctl --user --no-pager --lines=15 status "$SERVICE" || true
		fail "the portal does not answer on port $PORT; its last lines are above"
	fi
}

install() {
	refuse_real_service_in_worktree
	if ! systemctl --user is-active --quiet "$SERVICE" && port_is_taken; then
		fail "port $PORT is taken, most likely by a portal in a terminal; stop that one with Ctrl+C and run this again"
	fi
	write_unit
	systemctl --user daemon-reload
	systemctl --user enable --quiet "$SERVICE"
	systemctl --user restart "$SERVICE"
	say_whether_it_answers
	echo "Installed: $UNIT_FILE"
}

uninstall() {
	systemctl --user disable --now --quiet "$SERVICE" 2>/dev/null || true
	rm -f "$UNIT_FILE"
	systemctl --user daemon-reload
	echo "OK: the service is removed. The record in data/ is left alone."
}

command="${1:-}"
case "$command" in
install)
	require_systemd
	install
	;;
uninstall)
	require_systemd
	uninstall
	;;
start | restart)
	require_systemd
	require_installed
	systemctl --user "$command" "$SERVICE"
	say_whether_it_answers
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
	systemctl --user --no-pager --lines=15 status "$SERVICE" || true
	;;
logs)
	require_systemd
	require_installed
	exec journalctl --user --unit "$SERVICE" --lines=50 --follow --output=cat
	;;
*)
	sed -n '2,23p' "$0" | sed 's/^# \{0,1\}//'
	[ -z "$command" ] || fail "unknown command: $command"
	;;
esac
