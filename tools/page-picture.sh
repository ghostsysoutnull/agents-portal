#!/usr/bin/env bash
# Takes a picture of a page, with a browser that has no window, so that an
# agent can look at a page before a human does.
#
# Usage: bash tools/page-picture.sh <address> <file.png> [width]
#
#   address   The page, such as http://127.0.0.1:4270/projects/AP/totals
#   file.png  Where the picture goes. It holds the whole page, top to bottom.
#   width     The window's width in pixels. 1400 when left out.
#
# - The browser is Playwright's Chromium. It is kept outside the repository,
#   in ~/.cache: the first run fetches it, about 130 MB, and later runs do not.
# - Nothing of it is a dependency of the portal.
set -euo pipefail

if [ "$#" -lt 2 ]; then
	sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'
	exit 1
fi

address=$1
file=$(realpath -m "$2")
width=${3:-1400}
home=${XDG_CACHE_HOME:-$HOME/.cache}/agents-portal-page-picture

# nvm's node and npm, when the shell has none.
if ! command -v npm >/dev/null 2>&1 && [ -s "$HOME/.nvm/nvm.sh" ]; then
	# shellcheck disable=SC1091
	source "$HOME/.nvm/nvm.sh" >/dev/null
fi

if [ ! -d "$home/node_modules/playwright" ]; then
	mkdir -p "$home"
	(cd "$home" && npm init -y >/dev/null && npm install --silent playwright)
fi
(cd "$home" && npx playwright install chromium >/dev/null)

cat > "$home/picture.mjs" <<'SCRIPT'
import { chromium } from "playwright";

const [address, file, width] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({
	viewport: { width: Number(width), height: 900 },
});
await page.goto(address);
await page.screenshot({ path: file, fullPage: true });
await browser.close();
SCRIPT

(cd "$home" && node picture.mjs "$address" "$file" "$width")
echo "OK: the picture is in $file"
