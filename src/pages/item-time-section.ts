import { type Html, html } from "./html.ts";
import type { ItemAnswer } from "./item-answer.ts";
import { lengthText } from "./length-text.ts";

// A work item's working time, waiting, and elapsed time once it is done.
// Without runs there is no data, which is not the same as none.
export function itemTimeSection({
	time,
	claims,
	runs,
}: Pick<ItemAnswer, "time" | "claims" | "runs">): Html {
	if (claims.length === 0) {
		return html`<h2>Time</h2>
<p class="muted">Never claimed.</p>`;
	}
	const working = runs.length === 0 ? "no data" : lengthText(time.workingMs);
	const waiting = runs.length === 0 ? "no data" : lengthText(time.waitingMs);
	const elapsed =
		time.elapsedMs === undefined
			? html``
			: html` Elapsed: ${lengthText(time.elapsedMs)}.`;
	return html`<h2>Time</h2>
<p>Working time: ${working}. Waiting: ${waiting}.${elapsed}</p>`;
}
