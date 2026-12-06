import { type Html, html } from "./html.ts";
import type { HandoffAnswer } from "./project-answer.ts";
import { isBlank, isListEntry, linesText, PLAIN_LINES } from "./text-lines.ts";
import type { TimeText } from "./time-text.ts";

// The project's last handoff: its session, when, and what was done, what is
// left and what was learned. Left is open; Done and Learned are folded.
export class LastHandoffSection {
	readonly #times: TimeText;

	constructor(times: TimeText) {
		this.#times = times;
	}

	render(handoff?: HandoffAnswer): Html {
		if (handoff === undefined) {
			return html`<h2>Last handoff</h2>
<p class="muted">No handoff yet.</p>`;
		}
		const { session, at, done, left, learned } = handoff;
		return html`<h2>Last handoff</h2>
<p class="muted">session ${session}, at <span class="time">${this.#times.clockTime(at)}</span></p>
${foldedPart("Done", done)}
${openPart("Left", left)}
${foldedPart("Learned", learned)}`;
	}
}

// Under its name and the count of its entries, open at a click. An empty or
// blank one is not folded.
function foldedPart(name: string, text: string): Html {
	if (isBlank(text)) {
		return openPart(name, text);
	}
	return html`<details>
<summary>${summaryOf(name, text)}</summary>
${handoffText(text)}
</details>`;
}

// Such as "Done (10)", or "Done" for a text that has no list.
function summaryOf(name: string, text: string): string {
	const entryCount = text.split("\n").filter(isListEntry).length;
	return entryCount === 0 ? name : `${name} (${entryCount})`;
}

function openPart(name: string, text: string): Html {
	return html`<h3>${name}</h3>
${handoffText(text)}`;
}

// By the rule for lines. An id in the text is text, and is not linked.
function handoffText(text: string): Html {
	if (isBlank(text)) {
		return html`<p class="muted">Nothing.</p>`;
	}
	return linesText(text.split("\n"), PLAIN_LINES);
}
