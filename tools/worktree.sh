#!/usr/bin/env bash
# Makes one more folder of this repository, a git worktree, so that one more
# session can build in it while others build in theirs. Any number of them.
#
# Usage: bash tools/worktree.sh <command> [name]
#
#   ready    Makes the worktree, or brings it up to date with origin's main,
#            and installs its dependencies. Run it before each session there.
#            Refused while it holds changes that are not committed.
#   remove   Removes the worktree and its branch. Refused while it holds work
#            that is not pushed.
#
# - The name is "second" unless one is given. The worktree is the folder
#   beside the main one, named after it: agents-portal-second.
# - Its branch has the worktree's name and follows origin's main. Push from
#   it with: git push origin HEAD:main
# - The name "service" is refused: agents-portal-service is the folder the
#   portal runs, made by tools/portal-service.sh.
# - It works from the main folder and from any worktree alike.

set -eo pipefail

# shellcheck source=tools/portal-places.sh
. "$(dirname "$0")/portal-places.sh"

NAME_SHAPE='^[a-z][a-z0-9-]*$'

usage() {
	sed -n '2,19p' "$0" | sed 's/^# \{0,1\}//'
}

branch_exists() {
	git -C "$MAIN_FOLDER" show-ref --verify --quiet "refs/heads/$NAME"
}

make_worktree() {
	if branch_exists; then
		git -C "$MAIN_FOLDER" worktree add "$FOLDER" "$NAME"
	else
		git -C "$MAIN_FOLDER" worktree add --track -b "$NAME" "$FOLDER" origin/main
	fi
}

# What both commands need of the worktree before they touch it: it is on its
# own branch, no rebase is under way, and nothing in it is uncommitted.
require_settled() {
	local git_dir
	git_dir="$(git -C "$FOLDER" rev-parse --absolute-git-dir)"
	if [ -d "$git_dir/rebase-merge" ] || [ -d "$git_dir/rebase-apply" ]; then
		fail "a rebase is under way in $FOLDER; finish it there with git rebase --continue, or undo it with git rebase --abort"
	fi
	[ "$(git -C "$FOLDER" symbolic-ref --quiet --short HEAD || true)" = "$NAME" ] ||
		fail "$FOLDER is not on its branch $NAME; switch back with: git -C $FOLDER switch $NAME"
	[ -z "$(git -C "$FOLDER" status --porcelain)" ] ||
		fail "$FOLDER has changes that are not committed; it is left as it is"
}

# Commits of the branch that are not pushed are written anew on origin's main.
bring_up_to_date() {
	require_settled
	git -C "$FOLDER" rebase --quiet origin/main ||
		fail "origin's main does not fit on the commits in $FOLDER; settle it there with git rebase --continue, or undo it with git rebase --abort"
}

# Claude Code keeps the approval of the portal's MCP server in a file that git
# does not carry, so the worktree gets a copy.
copy_approval() {
	local approval=".claude/settings.local.json"
	if [ -f "$MAIN_FOLDER/$approval" ] && [ ! -f "$FOLDER/$approval" ]; then
		mkdir -p "$FOLDER/.claude"
		cp "$MAIN_FOLDER/$approval" "$FOLDER/$approval"
	fi
}

ready() {
	git -C "$MAIN_FOLDER" fetch --quiet origin || fail "could not fetch from origin"
	if [ -e "$FOLDER" ] && [ ! -e "$FOLDER/.git" ]; then
		fail "$FOLDER exists and is not a worktree of this repository"
	fi
	if [ ! -e "$FOLDER" ]; then
		# Forgets a worktree whose folder was deleted by hand.
		git -C "$MAIN_FOLDER" worktree prune
		make_worktree
	fi
	bring_up_to_date
	copy_approval
	install_dependencies "$FOLDER" ||
		fail "the dependencies could not be installed in $FOLDER"
	echo "OK: $FOLDER is ready, at $(git -C "$FOLDER" log -1 --format='%h %s')"
	echo "Start a session there with: cd $FOLDER && claude"
}

remove() {
	[ -e "$FOLDER/.git" ] || fail "there is no worktree at $FOLDER"
	require_settled
	git -C "$MAIN_FOLDER" fetch --quiet origin || fail "could not fetch from origin"
	[ -z "$(git -C "$MAIN_FOLDER" log --oneline "origin/main..refs/heads/$NAME")" ] ||
		fail "the branch $NAME has commits that are not pushed; push them from $FOLDER with: git push origin HEAD:main"
	# Forced only past the dependencies, which git does not know: the checks
	# above have seen that no work is in the folder.
	git -C "$MAIN_FOLDER" worktree remove --force "$FOLDER"
	git -C "$MAIN_FOLDER" branch --quiet -D "$NAME"
	echo "OK: the worktree $FOLDER and its branch $NAME are removed."
}

command="${1:-}"
NAME="${2:-second}"
[[ "$NAME" =~ $NAME_SHAPE ]] || fail "a name is lower-case letters, digits and dashes: $NAME"
[ "$NAME" != "main" ] || fail "main is the main folder's branch; choose another name"
[ "$NAME" != "service" ] || fail "service is the name of the folder the portal runs, which no session builds in; choose another name"
FOLDER="$(dirname "$MAIN_FOLDER")/$(basename "$MAIN_FOLDER")-$NAME"

case "$command" in
ready)
	ready
	;;
remove)
	remove
	;;
*)
	usage
	[ -z "$command" ] || fail "unknown command: $command"
	;;
esac
