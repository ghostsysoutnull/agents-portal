import { noDescriptionLine } from "./head-lines.ts";
import { type Html, html } from "./html.ts";
import type { NoteAnswer } from "./item-answer.ts";
import { noteByline } from "./notes-section.ts";
import { panel } from "./panel.ts";
import { type TextLook, textInParts } from "./text-in-parts.ts";
import { isBlank } from "./text-lines.ts";
import type { TimeText } from "./time-text.ts";

// The description and the closing note, each a panel with its text in parts,
// side by side when there are two and the page is wide enough. A blank
// description has no panel and reads "No description.".
export class ItemTexts {
	readonly #times: TimeText;
	readonly #project: string;
	readonly #look: TextLook;

	constructor(times: TimeText, project: string, look: TextLook) {
		this.#times = times;
		this.#project = project;
		this.#look = look;
	}

	render(description: string, closingNote?: NoteAnswer): Html {
		const hasDescription = !isBlank(description);
		const panels = [
			...(hasDescription ? [this.#descriptionPanel(description)] : []),
			...(closingNote === undefined ? [] : [this.#closingPanel(closingNote)]),
		];
		return html`${hasDescription ? html`` : html`${noDescriptionLine()}\n`}${panelsOf(panels)}`;
	}

	#closingPanel(note: NoteAnswer): Html {
		return panel(
			html`Closing note`,
			html`${noteByline(this.#times, this.#project, note)}
${textInParts(note.text, this.#look)}`,
			"closing",
		);
	}

	#descriptionPanel(description: string): Html {
		return panel(html`Description`, textInParts(description, this.#look));
	}
}

function panelsOf(panels: readonly Html[]): Html {
	if (panels.length === 0) {
		return html``;
	}
	return html`<div class="two">
${panels}
</div>`;
}
