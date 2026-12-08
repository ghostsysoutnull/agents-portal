import { EDITED_FIELDS } from "./activity-answer.ts";
import {
	changedText,
	epicEndsOf,
	type PlaceNamed,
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

// Where the work items named in a history get their titles: the work items of
// the page's answer.
export type WorkItemTitles = ReadonlyMap<string, string>;

// The slice or the epic a page is about.
export type OwnGroup = {
	readonly kind: GroupKind;
	readonly number: number;
	// Given, the history names the work items' titles.
	readonly workItemTitles?: WorkItemTitles;
};

// A slice's or an epic's history, oldest first, on its own page: it is "it",
// or goes without saying. Each work item named links to its Item page, and
// each other slice or epic to its page. When given the titles of work items,
// it names each work item's title, muted, after it, and the new title of an
// edit; without them it keeps to the shorter words.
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
${this.renderTable(history)}`;
	}

	renderTable(history: readonly GroupHistoryEvent[]): Html {
		return html`<table>
<thead><tr><th>Time</th><th>Who</th><th>What happened</th></tr></thead>
<tbody>${history.map((event) => this.#row(event))}</tbody>
</table>`;
	}

	#row(event: GroupHistoryEvent): Html {
		return html`<tr><td class="time">${this.#times.clockTime(event.at)}</td><td>${whoText(this.#project, event.actor)}</td><td>${this.#sentence(event)}</td></tr>
`;
	}

	#sentence(event: GroupHistoryEvent): Html | string {
		switch (event.kind) {
			case "slice-created":
			case "epic-created":
				return `created the ${this.#own.kind.word}`;
			case "slice-edited":
			case "epic-edited": {
				return this.#edited(event.details);
			}
			case "item-placed":
				return this.#placed(event.details.item, sliceEndsOf(event.details));
			case "item-placed-in-epic":
				return this.#placed(event.details.item, epicEndsOf(event.details));
		}
	}

	// With titles, an edit of the title names the new one.
	#edited(details: {
		readonly title?: string;
		readonly description?: string;
	}): Html | string {
		const { title } = details;
		if (this.#own.workItemTitles === undefined || title === undefined) {
			return changedText(EDITED_FIELDS.filter((field) => field in details));
		}
		const andDescription =
			"description" in details ? " and the description" : "";
		return html`changed the title to "${title}"${andDescription}`;
	}

	// The work item, linked, and its title when the page has the titles.
	#itemNamed(id: string): Html {
		const link = workItemLink(this.#project, id);
		const title = this.#own.workItemTitles?.get(id);
		if (title === undefined) {
			return link;
		}
		return html`${link} <span class="muted">(${title})</span>`;
	}

	// The one the page is about is the one placed in or the one left.
	#placed(placedItem: string, ends: PlacingEnds<PlaceNamed>): Html {
		const item = this.#itemNamed(placedItem);
		if (ends.into === undefined) {
			return html`took ${item} out of it`;
		}
		if (ends.into.number !== this.#own.number) {
			return html`moved ${item} out of it to ${this.#links.link(ends.into.number, ends.into.title)}`;
		}
		if (ends.from === undefined) {
			return html`placed ${item} in it`;
		}
		return html`moved ${item} into it from ${this.#links.link(ends.from.number, ends.from.title)}`;
	}
}
