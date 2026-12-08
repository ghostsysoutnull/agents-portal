import { HandoffCard } from "./handoff-card.ts";
import { type Html, html } from "./html.ts";
import { panel } from "./panel.ts";
import type { PathLinks } from "./path-links.ts";
import type { HandoffAnswer } from "./project-answer.ts";
import type { TimeText } from "./time-text.ts";

// The project's last handoff, as a card.
export class LastHandoffSection {
	readonly #card: HandoffCard;

	constructor(times: TimeText, project: string, links: PathLinks) {
		this.#card = new HandoffCard(times, project, links);
	}

	render(handoff?: HandoffAnswer): Html {
		return panel(
			html`Last handoff`,
			handoff === undefined
				? html`<p class="muted">No handoff yet.</p>`
				: this.#card.render(handoff),
		);
	}
}
