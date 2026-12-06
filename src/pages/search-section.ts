import { type Html, html } from "./html.ts";
import { kindMark, statusMark } from "./marks.ts";
import { projectPath } from "./project-paths.ts";
import type {
	HandoffMatch,
	SearchAnswer,
	WorkItemMatch,
} from "./search-answer.ts";
import type { TimeText } from "./time-text.ts";
import { workItemLink } from "./work-item-link.ts";

// The box that searches the project, and with a search, what it found.
export class SearchSection {
	readonly #times: TimeText;
	readonly #project: string;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#project = project;
	}

	// The text is the search as given, empty when there is none. The answer is
	// there when the page searched.
	render(text: string, answer?: SearchAnswer): Html {
		return html`<h2>Search</h2>
<form class="search" method="get" action="${projectPath(this.#project)}">
<input type="search" name="search" value="${text}" aria-label="Search this project" placeholder="Words of a work item, a note or a handoff">
<button type="submit">Search</button>
</form>
${answer === undefined ? html`` : this.#found(text, answer)}`;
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

	#handoffRow({ session, at, where, line }: HandoffMatch): Html {
		const found = html`handoff of session ${session}, at <span class="time">${this.#times.clockTime(at)}</span>`;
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
