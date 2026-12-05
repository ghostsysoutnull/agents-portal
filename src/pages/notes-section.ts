import { type Html, html } from "./html.ts";
import type { NoteAnswer } from "./item-answer.ts";
import type { TimeText } from "./time-text.ts";
import { whoText } from "./who-text.ts";

// A work item's notes, oldest first, each keeping its line breaks.
export class NotesSection {
	readonly #times: TimeText;

	constructor(times: TimeText) {
		this.#times = times;
	}

	render(notes: readonly NoteAnswer[]): Html {
		if (notes.length === 0) {
			return html`<h2>Notes</h2>
<p class="muted">No notes.</p>`;
		}
		return html`<h2>Notes</h2>
${notes.map((note) => this.#note(note))}`;
	}

	#note({ at, actor, text }: NoteAnswer): Html {
		return html`<p class="muted"><span class="time">${this.#times.clockTime(at)}</span>, ${whoText(actor)}</p>
<p class="text">${text}</p>
`;
	}
}
