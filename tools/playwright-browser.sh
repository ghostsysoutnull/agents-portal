# Where Playwright's Chromium is kept, and how it is fetched there. Sourced by
# tools/page-picture.sh and tools/site-refresh.sh, after they have loaded nvm.
#
# - browser_home is in ~/.cache, outside the repository: the first fetch takes
#   about 130 MB, and later ones nothing.
# - fetch_browser stops at the first step that fails, and fails, even when it
#   is called where `set -e` does not hold, such as before `||`.
# - Nothing of it is a dependency of the portal.

browser_home=${XDG_CACHE_HOME:-$HOME/.cache}/agents-portal-page-picture

fetch_browser() {
	if [ ! -d "$browser_home/node_modules/playwright" ]; then
		mkdir -p "$browser_home" || return 1
		(cd "$browser_home" && npm init -y >/dev/null && npm install --silent playwright) || return 1
	fi
	(cd "$browser_home" && npx playwright install chromium >/dev/null) || return 1
}
