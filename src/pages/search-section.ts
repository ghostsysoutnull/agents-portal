import { type Html, html } from "./html.ts";
import { kindMark, statusMark } from "./marks.ts";
import { panel } from "./panel.ts";
import type {
	HandoffMatch,
	SearchAnswer,
	WorkItemMatch,
} from "./search-answer.ts";
import { sessionLink } from "./session-link.ts";
import type { TimeText } from "./time-text.ts";
import { workItemLink } from "./work-item-link.ts";

// What a search of the project found, as a panel.
export class SearchSection {
	readonly #times: TimeText;
	readonly #project: string;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#project = project;
	}

	render(text: string, answer: SearchAnswer): Html {
		return panel(html`Search`, this.#found(text, answer));
	}

	#found(text: string, { matches, notShown }: SearchAnswer): Html {
		if (matches.length === 0) {
			return html`<p class="muted">${`Nothing found for "${text}".`}</p>`;
		}
		const rows = matches.map((match) =>
			"item" in match ? this.#itemRow(match) : this.#handoffRow(match),
		);
		return html`<p>${countLine(text, matches.length, notShown)}</p>
<table class="matches">
<thead><tr><th>Found</th><th>In</th><th>Line</th></tr></thead>
<tbody>${rows}</tbody>
</table>`;
	}

	#itemRow(match: WorkItemMatch): Html {
		const { item, kind, status, title, where, line } = match;
		const found = html`${workItemLink(this.#project, item)} ${kindMark(kind)} ${statusMark(status)} ${title}`;
		return row(found, where, where === "title" ? "" : line);
	}

	#handoffRow(match: HandoffMatch): Html {
		const { session, sessionName, at, where, line } = match;
		const written = { number: session, name: sessionName };
		const found = html`handoff of ${sessionLink(this.#project, written)}, at <span class="time">${this.#times.clockTime(at)}</span>`;
		return row(found, where, line);
	}
}

function row(found: Html, where: string, line: string): Html {
	return html`<tr><td>${found}</td><td>${where}</td><td>${line}</td></tr>
`;
}

function countLine(text: string, shown: number, notShown: number): string {
	if (notShown > 0) {
		return `The first ${shown} of ${shown + notShown} matches for "${text}". Narrow the search to see the others.`;
	}
	const count = shown === 1 ? "1 match" : `${shown} matches`;
	return `${count} for "${text}".`;
}
