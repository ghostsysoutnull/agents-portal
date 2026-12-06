import { type Html, html } from "./html.ts";

// A few lines of script that ask for the page again at each interval and put
// its new <main> in place of the old. Only the answer of the newest ask is
// shown: one asked for earlier that arrives later is dropped. A fold the
// human opened, found by its id, stays open in the new content. When the
// portal does not answer, the content stays and a line says so until an
// answer comes. Other script of the page may show it as it is now at once,
// with showPageAsItIsNow(), without starting a second chain of updates, and
// may add to newPageSteps a function that is given each new page before it is
// shown. Without the script the page is a plain page.
export function selfUpdate(interval: Temporal.Duration): Html {
	return html`<p id="no-answer" class="notice" hidden>The portal does not answer. This page shows what it last got, and keeps asking.</p>
<script>
const UPDATE_INTERVAL_MS = ${interval.total("milliseconds")};
const newPageSteps = [];
let newestAsk = 0;
function keepOpenFolds(oldMain, newPage) {
	for (const fold of oldMain.querySelectorAll("details[open][id]")) {
		newPage.getElementById(fold.id)?.setAttribute("open", "");
	}
}
async function showPageAsItIsNow() {
	newestAsk += 1;
	const ask = newestAsk;
	const notice = document.getElementById("no-answer");
	try {
		const response = await fetch(location.href, { cache: "no-store" });
		if (response.status !== 200) {
			throw new Error("The portal answered " + response.status);
		}
		const text = await response.text();
		if (ask !== newestAsk) {
			return;
		}
		const page = new DOMParser().parseFromString(text, "text/html");
		const main = document.querySelector("main");
		for (const step of newPageSteps) {
			step(page);
		}
		keepOpenFolds(main, page);
		main.replaceWith(page.querySelector("main"));
		notice.hidden = true;
	} catch {
		notice.hidden = false;
	}
}
async function update() {
	await showPageAsItIsNow();
	setTimeout(update, UPDATE_INTERVAL_MS);
}
setTimeout(update, UPDATE_INTERVAL_MS);
</script>`;
}
