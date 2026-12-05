import { type Html, html } from "./html.ts";

// A few lines of script that ask for the page again at each interval and put
// its new <main> in place of the old. A fold the human opened, found by its
// id, stays open in the new content. When the portal does not answer, the
// content stays and a line says so until an answer comes. Without the script
// the page is a plain page.
export function selfUpdate(interval: Temporal.Duration): Html {
	return html`<p id="no-answer" class="notice" hidden>The portal does not answer. This page shows what it last got, and keeps asking.</p>
<script>
const UPDATE_INTERVAL_MS = ${interval.total("milliseconds")};
function keepOpenFolds(oldMain, newPage) {
	for (const fold of oldMain.querySelectorAll("details[open][id]")) {
		newPage.getElementById(fold.id)?.setAttribute("open", "");
	}
}
async function update() {
	const notice = document.getElementById("no-answer");
	try {
		const response = await fetch(location.href, { cache: "no-store" });
		if (response.status !== 200) {
			throw new Error("The portal answered " + response.status);
		}
		const page = new DOMParser().parseFromString(await response.text(), "text/html");
		const main = document.querySelector("main");
		keepOpenFolds(main, page);
		main.replaceWith(page.querySelector("main"));
		notice.hidden = true;
	} catch {
		notice.hidden = false;
	} finally {
		setTimeout(update, UPDATE_INTERVAL_MS);
	}
}
setTimeout(update, UPDATE_INTERVAL_MS);
</script>`;
}
