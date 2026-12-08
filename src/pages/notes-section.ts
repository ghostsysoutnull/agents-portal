import { countedHeading } from "./counted-heading.ts";
import { type Html, html } from "./html.ts";
import type { NoteAnswer } from "./item-answer.ts";
import { panel } from "./panel.ts";
import { type TextLook, textInParts } from "./text-in-parts.ts";
import type { TimeText } from "./time-text.ts";
import { whoText } from "./who-text.ts";

// The notes listed under Notes, oldest first, each a card with its text in
// parts.
export class NotesSection {
	readonly #times: TimeText;
	readonly #project: string;
	readonly #look: TextLook;

	constructor(times: TimeText, project: string, look: TextLook) {
		this.#times = times;
		this.#project = project;
		this.#look = look;
	}

	render(notes: readonly NoteAnswer[]): Html {
		const heading = countedHeading("Notes", notes.length);
		if (notes.length === 0) {
			return panel(heading, html`<p class="muted">No notes.</p>`);
		}
		return panel(heading, html`${notes.map((note) => this.#card(note))}`);
	}

	#card(note: NoteAnswer): Html {
		return html`<section class="card note">${noteByline(this.#times, this.#project, note)}
${textInParts(note.text, this.#look)}</section>
`;
	}
}

// The clock time of a note and who added it.
export function noteByline(
	times: TimeText,
	project: string,
	{ at, actor }: NoteAnswer,
): Html {
	return html`<p class="muted byline"><span class="time">${times.clockTime(at)}</span>, ${whoText(project, actor)}</p>`;
}
