#!/usr/bin/env bash
# Takes the public site's pictures again, and writes its figures, from the
# running portal.
#
# Usage: bash tools/site-refresh.sh [address]
#
#   address   The portal, http://127.0.0.1:4270 when left out.
#
# - Reads the figures first, with tools/site-refresh.ts, then takes the five
#   pictures of pages and draws preview.png, with Playwright's Chromium, the
#   browser of tools/page-picture.sh, fetched by tools/playwright-browser.sh.
# - All or nothing: everything is made in a temporary folder of the system,
#   and moved into site/ only when all of it is there, the page last. The
#   temporary folder is removed whatever the outcome.
# - Never touches site/pictures/telegram.png. Commits nothing.
# - No picture shows the Telegram bot's name: the browser removes it from each
#   page, looks for it before and after the picture, and the run fails, naming
#   the page and not the name, when it is still there. The name travels in the
#   environment, and is never printed.
set -euo pipefail

if [ "$#" -gt 1 ]; then
	sed -n '2,19p' "$0" | sed 's/^# \{0,1\}//' >&2
	exit 1
fi

address=${1:-http://127.0.0.1:4270}
address=${address%/}
repository=$(cd "$(dirname "$0")/.." && pwd)
site=$repository/site
day=$(date +%F)
# Each picture's name, and its page. preview.png is drawn from the first.
pages=(
	"activity /projects/AP/activity"
	"project /projects/AP"
	"quality /projects/AP/totals"
	"defect /projects/AP/items/AP-200"
	"retrospective /projects/AP/retrospectives/10"
)

fail() {
	echo "FAILED: $1" >&2
	exit 1
}

temporary=$(mktemp -d -t site-refresh.XXXXXX)
trap 'rm -rf "$temporary"' EXIT
trap 'exit 1' INT TERM

cd "$repository"
NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
# shellcheck disable=SC1091
. "$NVM_DIR/nvm.sh" >/dev/null || fail "could not load nvm from $NVM_DIR"
nvm use >/dev/null || fail "nvm has no Node $(cat .nvmrc); run tools/install-node.sh"

bot_file=$temporary/bot-name
changes=$(node tools/site-refresh.ts "$address" "$day" site/index.html "$temporary/index.html" "$bot_file") ||
	exit 1
# Empty while Telegram is not connected.
SITE_BOT_NAME=$(cat "$bot_file")
export SITE_BOT_NAME

# shellcheck source=tools/playwright-browser.sh
. tools/playwright-browser.sh
fetch_browser || fail "the browser could not be fetched into $browser_home"

cat >"$browser_home/site-pictures.mjs" <<'SCRIPT'
// Usage: node site-pictures.mjs <folder> <address> <name> <path> [<name> <path>]...
// Takes the first screen of each page into <folder>/<name>.png, at twice the
// pixels, then draws preview.png from the first picture. The Telegram bot's
// name, in SITE_BOT_NAME, is removed from each page and looked for before and
// after the picture; with no name, nothing is removed or looked for.
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const botName = process.env.SITE_BOT_NAME ?? "";
const [folder, address, ...pairs] = process.argv.slice(2);
const pictures = [];
for (let at = 0; at < pairs.length; at += 2) {
	pictures.push({ name: pairs[at], path: pairs[at + 1] });
}

const browser = await startBrowser();
try {
	await takePictures();
	await drawPreview(`${folder}/${pictures[0].name}.png`);
} catch (error) {
	console.error(`FAILED: ${error.message}`);
	process.exitCode = 1;
} finally {
	await browser.close();
}

async function startBrowser() {
	try {
		return await chromium.launch();
	} catch (error) {
		console.error(`FAILED: the browser could not be started: ${error.message}`);
		process.exit(1);
	}
}

async function takePictures() {
	const context = await browser.newContext({
		viewport: { width: 1440, height: 900 },
		deviceScaleFactor: 2,
		reducedMotion: "reduce",
	});
	const page = await context.newPage();
	for (const { name, path } of pictures) {
		const response = await page.goto(`${address}${path}`, { waitUntil: "networkidle" });
		if (response?.status() !== 200) {
			throw new Error(`${address}${path} answered ${response?.status()}`);
		}
		await hideBotName(page, name);
		await page.screenshot({ path: `${folder}/${name}.png` });
		await requireNoBotName(page, name);
	}
	await context.close();
}

async function hideBotName(page, name) {
	if (botName === "") {
		return;
	}
	await page.evaluate((bot) => {
		const via = `via @${bot}`;
		for (const element of document.body.querySelectorAll("*")) {
			const ownText = [...element.childNodes]
				.filter((node) => node.nodeType === Node.TEXT_NODE)
				.map((node) => node.textContent)
				.join("")
				.trim();
			if (ownText === via) {
				element.remove();
			}
		}
	}, botName);
	await requireNoBotName(page, name);
}

// The Activity page asks for itself again every 5 seconds and puts the line
// back, so the look is made again after the picture.
async function requireNoBotName(page, name) {
	if (botName === "" || !(await showsBotName(page))) {
		return;
	}
	throw new Error(
		`the picture of the ${name} page would show the Telegram bot's name; run it again, and if it fails each time, a text of the record quotes the name: tell the human which page`,
	);
}

async function showsBotName(page) {
	return await page.evaluate((bot) => {
		const wanted = bot.toLowerCase();
		const has = (text) => text.toLowerCase().includes(wanted);
		const elements = [document.body, ...document.body.querySelectorAll("*")];
		return (
			has(document.body.textContent) ||
			elements.some((element) =>
				[...element.attributes].some((attribute) => has(attribute.value)),
			)
		);
	}, botName);
}

// The top of the picture, 1,200 pixels wide and cut to 630 high.
async function drawPreview(file) {
	const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
	const source = readFileSync(file).toString("base64");
	await page.setContent(
		`<body style="margin:0"><img style="display:block;width:1200px" src="data:image/png;base64,${source}"></body>`,
	);
	await page.screenshot({ path: `${folder}/preview.png` });
	await page.close();
}
SCRIPT

names=()
page_arguments=()
for entry in "${pages[@]}"; do
	read -r name path <<<"$entry"
	names+=("$name")
	page_arguments+=("$name" "$path")
done
mkdir "$temporary/pictures"
(cd "$browser_home" && node site-pictures.mjs "$temporary/pictures" "$address" "${page_arguments[@]}") ||
	exit 1

moved=()
move() {
	mv "$temporary/$1" "$site/$1" || {
		echo "FAILED: could not move $1 into $site; moved before it: ${moved[*]:-nothing}." >&2
		echo "Run it again, and it makes them all again." >&2
		exit 1
	}
	moved+=("$site/$1")
}
mkdir -p "$site/pictures"
for name in "${names[@]}" preview; do
	move "pictures/$name.png"
done
move index.html

echo "The pictures it wrote, of $day:"
for name in "${names[@]}" preview; do
	echo "  $site/pictures/$name.png"
done
if [ -n "$changes" ]; then
	echo "The figures that changed, before -> after:"
	sed 's/^/  /' <<<"$changes"
else
	echo "No figure changed."
fi
echo "OK: site/ holds the pictures and the figures of $day."
