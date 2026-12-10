# shellcheck shell=bash
# This build's own steps for a worktree. The worktree script runs them with
# bash in the worktree, after it makes it and after it brings it up to date.
# They install the dependencies when their list changed, as the service's
# script does.

set -eo pipefail

# shellcheck source=tools/portal-places.sh
. tools/portal-places.sh

install_dependencies "$PWD" ||
	fail "the dependencies could not be installed in $PWD"
