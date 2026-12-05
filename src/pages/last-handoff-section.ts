import { type Html, html } from "./html.ts";
import type { HandoffAnswer } from "./project-answer.ts";
import type { TimeText } from "./time-text.ts";

// The project's last handoff: its session, when, and what was done, what is
// left and what was learned, each with its line breaks.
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
<h3>Done</h3>
${handoffText(done)}
<h3>Left</h3>
${handoffText(left)}
<h3>Learned</h3>
${handoffText(learned)}`;
	}
}

// An id in the text is text, and is not linked.
function handoffText(text: string): Html {
	return text === ""
		? html`<p class="muted">Nothing.</p>`
		: html`<p class="text">${text}</p>`;
}
