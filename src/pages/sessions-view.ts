import { type Html, html } from "./html.ts";
import { placeHead } from "./location-head.ts";
import { framedPage } from "./page-frame.ts";
import { panel } from "./panel.ts";
import type { SessionsAnswer } from "./sessions-answer.ts";
import { SessionsTable } from "./sessions-table.ts";
import { TimeText } from "./time-text.ts";
import { countText } from "./tokens-figure.ts";

const HEADING = "Sessions";

// The Sessions page: every session of a project, newest first, as of when it
// was loaded, made from what its sessions address answers.
export class SessionsView {
	readonly #answer: SessionsAnswer;
	readonly #times: TimeText;

	constructor(answer: SessionsAnswer, timeZone: string) {
		this.#answer = answer;
		this.#times = new TimeText(timeZone, answer.asOf);
	}

	render(): Html {
		const { project, asOf } = this.#answer;
		const head = placeHead(this.#times, { project, asOf, place: HEADING });
		return framedPage({
			title: `${project.key} ${HEADING}`,
			main: html`${head}
${this.#panel()}`,
			mainClass: "wide",
		});
	}

	// The answer is the first session first.
	#panel(): Html {
		const { project, sessions } = this.#answer;
		const table = new SessionsTable(this.#times, project.key);
		return panel(
			html`${HEADING} <span class="count">${countText(sessions.length)}</span>`,
			table.render(sessions.toReversed()),
		);
	}
}
