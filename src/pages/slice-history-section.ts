import { EDITED_FIELDS, type ItemPlacedDetails } from "./activity-answer.ts";
import { changedText } from "./feed-sentences.ts";
import { type Html, html } from "./html.ts";
import type { SliceHistoryEvent } from "./slice-answer.ts";
import { sliceLink } from "./slice-text.ts";
import type { TimeText } from "./time-text.ts";
import { whoText } from "./who-text.ts";
import { workItemLink } from "./work-item-link.ts";

// A slice's history, oldest first, on its own page: the slice is "it", or
// goes without saying. Each work item named links to its Item page, and each
// other slice to its Slice page.
export class SliceHistorySection {
	readonly #times: TimeText;
	readonly #project: string;
	readonly #ownSlice: number;

	constructor(times: TimeText, project: string, ownSlice: number) {
		this.#times = times;
		this.#project = project;
		this.#ownSlice = ownSlice;
	}

	render(history: readonly SliceHistoryEvent[]): Html {
		return html`<h2>History</h2>
<table>
<thead><tr><th>Time</th><th>Who</th><th>What happened</th></tr></thead>
<tbody>${history.map((event) => this.#row(event))}</tbody>
</table>`;
	}

	#row(event: SliceHistoryEvent): Html {
		return html`<tr><td class="time">${this.#times.clockTime(event.at)}</td><td>${whoText(event.actor)}</td><td>${this.#sentence(event)}</td></tr>
`;
	}

	#sentence(event: SliceHistoryEvent): Html | string {
		switch (event.kind) {
			case "slice-created":
				return "created the slice";
			case "slice-edited": {
				const { details } = event;
				return changedText(EDITED_FIELDS.filter((field) => field in details));
			}
			case "item-placed":
				return this.#placed(event.details);
		}
	}

	// The slice the page is about is the one placed in or the one left.
	#placed(placing: ItemPlacedDetails): Html {
		const item = workItemLink(this.#project, placing.item);
		if (!("slice" in placing)) {
			return html`took ${item} out of it`;
		}
		if (placing.slice !== this.#ownSlice) {
			return html`moved ${item} out of it to ${this.#link(placing.slice)}`;
		}
		if (placing.from === undefined) {
			return html`placed ${item} in it`;
		}
		return html`moved ${item} into it from ${this.#link(placing.from)}`;
	}

	#link(slice: number): Html {
		return sliceLink(this.#project, slice);
	}
}
