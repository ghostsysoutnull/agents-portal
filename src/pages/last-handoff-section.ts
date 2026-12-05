import { type Html, html } from "./html.ts";
import type { HandoffAnswer } from "./project-answer.ts";
import type { TimeText } from "./time-text.ts";

const LIST_ENTRY = "- ";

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

// A line that starts with "- " is an entry of a list; any other line is shown
// as it is, and a blank one only parts what comes before it from what comes
// after. An id in the text is text, and is not linked.
function handoffText(text: string): Html {
	if (isBlank(text)) {
		return html`<p class="muted">Nothing.</p>`;
	}
	const blocks: Html[] = [];
	let entries: string[] = [];
	for (const line of text.split("\n")) {
		if (isListEntry(line)) {
			entries.push(line.slice(LIST_ENTRY.length));
			continue;
		}
		blocks.push(listOf(entries));
		entries = [];
		if (!isBlank(line)) {
			blocks.push(html`<p class="text">${line}</p>\n`);
		}
	}
	return html`${blocks}${listOf(entries)}`;
}

// Nothing for no entries.
function listOf(entries: readonly string[]): Html {
	if (entries.length === 0) {
		return html``;
	}
	return html`<ul>${entries.map((entry) => html`<li>${entry}</li>\n`)}</ul>\n`;
}

function isListEntry(line: string): boolean {
	return line.startsWith(LIST_ENTRY);
}

function isBlank(text: string): boolean {
	return text.trim() === "";
}
