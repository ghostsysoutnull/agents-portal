import { noDescriptionLine } from "./head-lines.ts";
import { type Html, html } from "./html.ts";
import type { NoteAnswer } from "./item-answer.ts";
import { noteByline } from "./notes-section.ts";
import { textInParts } from "./text-in-parts.ts";
import { isBlank } from "./text-lines.ts";
import type { TimeText } from "./time-text.ts";

// The description and the closing note, each a card with its text in parts,
// side by side when there are two and the page is wide enough. A blank
// description has no card and reads "No description.".
export class ItemTexts {
	readonly #times: TimeText;

	constructor(times: TimeText) {
		this.#times = times;
	}

	render(description: string, closingNote?: NoteAnswer): Html {
		const hasDescription = !isBlank(description);
		const cards = [
			...(hasDescription ? [descriptionCard(description)] : []),
			...(closingNote === undefined ? [] : [this.#closingCard(closingNote)]),
		];
		return html`${hasDescription ? html`` : html`${noDescriptionLine()}\n`}${cardsOf(cards)}`;
	}

	#closingCard(note: NoteAnswer): Html {
		return html`<section class="card closing"><h2>Closing note</h2>
${noteByline(this.#times, note)}
${textInParts(note.text)}</section>`;
	}
}

function descriptionCard(description: string): Html {
	return html`<section class="card"><h2>Description</h2>
${textInParts(description)}</section>`;
}

// A card that stands alone is narrower than two side by side.
function cardsOf(cards: readonly Html[]): Html {
	if (cards.length === 0) {
		return html``;
	}
	const cardsClass = cards.length === 1 ? "cards alone" : "cards";
	return html`<div class="${cardsClass}">
${cards}
</div>`;
}
