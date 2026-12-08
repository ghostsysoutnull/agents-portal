import { clockHtml } from "./clock-html.ts";
import { type Html, html } from "./html.ts";
import type { PathLinks } from "./path-links.ts";
import type { HandoffAnswer } from "./project-answer.ts";
import { sessionLink } from "./session-link.ts";
import {
	isBlank,
	isListEntry,
	type LineWriters,
	linesText,
} from "./text-lines.ts";
import type { TimeText } from "./time-text.ts";

// A handoff as a card: its session, when, and what was done, what is left and
// what was learned. Left is open; Done and Learned are folded. A path in it is
// linked by the links given, backticks or not.
export class HandoffCard {
	readonly #times: TimeText;
	readonly #project: string;
	readonly #lines: LineWriters;

	constructor(times: TimeText, project: string, links: PathLinks) {
		this.#times = times;
		this.#project = project;
		this.#lines = { entry: links.render, paragraph: links.render };
	}

	render(handoff: HandoffAnswer): Html {
		const { session, sessionName, at, done, left, learned } = handoff;
		const written = { number: session, name: sessionName };
		return html`<div class="session handoff"><div class="session-head"><span class="name">${sessionLink(this.#project, written, `Session ${session}`)}</span><span class="muted">handed off at</span> ${clockHtml(this.#times.clockTime(at), "time")}</div>
<div class="handoff-body">
${this.#foldedPart("Done", done)}
${this.#openPart("Left", left)}
${this.#foldedPart("Learned", learned)}
</div></div>`;
	}

	// Under its name and the count of its entries, open at a click. An empty
	// or blank one is not folded.
	#foldedPart(name: string, text: string): Html {
		if (isBlank(text)) {
			return this.#openPart(name, text);
		}
		return html`<details>
<summary>${summaryOf(name, text)}</summary>
${this.#handoffText(text)}
</details>`;
	}

	#openPart(name: string, text: string): Html {
		return html`<h3>${name}</h3>
${this.#handoffText(text)}`;
	}

	// By the rule for lines. An id in the text is text, and is not linked; a
	// path is.
	#handoffText(text: string): Html {
		if (isBlank(text)) {
			return html`<p class="muted">Nothing.</p>`;
		}
		return linesText(text.split("\n"), this.#lines);
	}
}

// Such as "Done (10)", or "Done" for a text that has no list.
function summaryOf(name: string, text: string): string {
	const entryCount = text.split("\n").filter(isListEntry).length;
	return entryCount === 0 ? name : `${name} (${entryCount})`;
}
