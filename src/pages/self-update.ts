import { type Html, html } from "./html.ts";

// A few lines of script that ask for the page again at each interval and put
// its new <main> in place of the old; the head of the page is in <main>, so it
// is new too. Only the answer of the newest ask is shown: one asked for
// earlier that arrives later, or fails later, is dropped. A fold the human
// opened, found by its id, stays open in the new content. At each update the
// head's dot pulses once and its word "Live" fills again, unless the system
// asks for less motion.
// When the portal does not answer, the content stays and the head says since
// when, by the time of the last update it got, until an answer comes. Other
// script of the page may show it as it is now at once, with
// showPageAsItIsNow(), without starting a second chain of updates, and may add
// to newPageSteps a function that is given each new page before it is shown.
// An ask with no answer read to its end after the ask limit, 10 seconds in
// the page, is stopped and counts as failed, so the next update still comes.
// Without the script the page is a plain page.
export function selfUpdate(
	interval: Temporal.Duration,
	askLimit: Temporal.Duration,
): Html {
	return html`<script>
const UPDATE_INTERVAL_MS = ${interval.total("milliseconds")};
const ASK_LIMIT_MS = ${askLimit.total("milliseconds")};
const newPageSteps = [];
let newestAsk = 0;
function keepOpenFolds(oldMain, newPage) {
	for (const fold of oldMain.querySelectorAll("details[open][id]")) {
		newPage.getElementById(fold.id)?.setAttribute("open", "");
	}
}
function showUpdate(main) {
	if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
		return;
	}
	main.querySelector(".freshness.live .dot").classList.add("pulse");
	main.querySelector(".freshness.live .word").classList.add("filling");
}
function showNotAnswering(main) {
	const live = main.querySelector(".freshness.live");
	const down = main.querySelector(".freshness.down");
	down.querySelector(".clock").innerHTML = live.querySelector(".clock").innerHTML;
	live.hidden = true;
	down.hidden = false;
}
async function showPageAsItIsNow() {
	newestAsk += 1;
	const ask = newestAsk;
	const limit = new AbortController();
	const timer = setTimeout(() => limit.abort(), ASK_LIMIT_MS);
	try {
		const response = await fetch(location.href, {
			cache: "no-store",
			signal: limit.signal,
		});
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
		showUpdate(page);
		main.replaceWith(page.querySelector("main"));
	} catch {
		if (ask !== newestAsk) {
			return;
		}
		showNotAnswering(document.querySelector("main"));
	} finally {
		clearTimeout(timer);
	}
}
async function update() {
	await showPageAsItIsNow();
	setTimeout(update, UPDATE_INTERVAL_MS);
}
document.addEventListener("DOMContentLoaded", () => showUpdate(document.querySelector("main")));
setTimeout(update, UPDATE_INTERVAL_MS);
</script>`;
}
