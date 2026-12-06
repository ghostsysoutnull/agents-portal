import { EDITED_FIELDS } from "./activity-answer.ts";
import {
	changedText,
	epicEndsOf,
	type PlacingEnds,
	sliceEndsOf,
} from "./feed-sentences.ts";
import type { GroupHistoryEvent } from "./group-answer.ts";
import type { GroupKind } from "./group-kind.ts";
import { GroupLinks } from "./group-links.ts";
import { type Html, html } from "./html.ts";
import type { TimeText } from "./time-text.ts";
import { whoText } from "./who-text.ts";
import { workItemLink } from "./work-item-link.ts";

// The slice or the epic a page is about.
export type OwnGroup = {
	readonly kind: GroupKind;
	readonly number: number;
};

// A slice's or an epic's history, oldest first, on its own page: it is "it",
// or goes without saying. Each work item named links to its Item page, and
// each other slice or epic to its page.
export class GroupHistorySection {
	readonly #times: TimeText;
	readonly #project: string;
	readonly #own: OwnGroup;
	readonly #links: GroupLinks;

	constructor(times: TimeText, project: string, own: OwnGroup) {
		this.#times = times;
		this.#project = project;
		this.#own = own;
		this.#links = new GroupLinks(own.kind, project);
	}

	render(history: readonly GroupHistoryEvent[]): Html {
		return html`<h2>History</h2>
<table>
<thead><tr><th>Time</th><th>Who</th><th>What happened</th></tr></thead>
<tbody>${history.map((event) => this.#row(event))}</tbody>
</table>`;
	}

	#row(event: GroupHistoryEvent): Html {
		return html`<tr><td class="time">${this.#times.clockTime(event.at)}</td><td>${whoText(event.actor)}</td><td>${this.#sentence(event)}</td></tr>
`;
	}

	#sentence(event: GroupHistoryEvent): Html | string {
		switch (event.kind) {
			case "slice-created":
			case "epic-created":
				return `created the ${this.#own.kind.word}`;
			case "slice-edited":
			case "epic-edited": {
				const { details } = event;
				return changedText(EDITED_FIELDS.filter((field) => field in details));
			}
			case "item-placed":
				return this.#placed(event.details.item, sliceEndsOf(event.details));
			case "item-placed-in-epic":
				return this.#placed(event.details.item, epicEndsOf(event.details));
		}
	}

	// The one the page is about is the one placed in or the one left.
	#placed(placedItem: string, ends: PlacingEnds<number>): Html {
		const item = workItemLink(this.#project, placedItem);
		if (ends.into === undefined) {
			return html`took ${item} out of it`;
		}
		if (ends.into !== this.#own.number) {
			return html`moved ${item} out of it to ${this.#links.link(ends.into)}`;
		}
		if (ends.from === undefined) {
			return html`placed ${item} in it`;
		}
		return html`moved ${item} into it from ${this.#links.link(ends.from)}`;
	}
}
