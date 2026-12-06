import {
	type ActivityEntry,
	type FeedEntry,
	isRepositoryEntry,
	type WorkItemPlace,
} from "./activity-answer.ts";
import { FeedLines } from "./feed-lines.ts";
import { type Html, html } from "./html.ts";
import { whatHappenedMark } from "./marks.ts";
import { PlaceText } from "./place-text.ts";
import type { FeedLine } from "./repository-lines.ts";
import { saidLineOf } from "./said-line.ts";
import type { TimeText } from "./time-text.ts";

// The feed of a project, newest first, one row for each entry: a plain
// sentence after a mark for what happened, which names the work item it is
// about, then where that work item is now, and under it the first words of a
// note, a finding or a handoff.
export class FeedSection {
	readonly #times: TimeText;
	readonly #lines: FeedLines;
	readonly #places: PlaceText;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#lines = new FeedLines(project);
		this.#places = new PlaceText(project);
	}

	render(feed: readonly ActivityEntry[]): Html {
		if (feed.length === 0) {
			return html`<h2>Feed</h2>
<p class="muted">Nothing has happened yet.</p>`;
		}
		return html`<h2>Feed</h2>
<table>
<thead><tr><th>Time</th><th>Who</th><th>What happened</th></tr></thead>
<tbody>${feed.map((entry) => this.#row(entry))}</tbody>
</table>`;
	}

	#row(entry: ActivityEntry): Html {
		const { who, sentence } = this.#lineOf(entry);
		return html`<tr><td class="time">${this.#times.clockTime(entry.at)}</td><td class="who">${who}</td><td>${whatHappenedMark(entry.what)} ${sentence}</td></tr>
`;
	}

	#lineOf(entry: ActivityEntry): FeedLine {
		const { who, sentence } = this.#lines.write(entry);
		if (isRepositoryEntry(entry)) {
			return { who, sentence };
		}
		return {
			who,
			sentence: html`${sentence}${this.#places.write(placeOf(entry))}${saidLineOf(entry)}`,
		};
	}
}

// A placing's sentence names a slice or an epic already, so its line has no
// place.
function placeOf(entry: FeedEntry): WorkItemPlace {
	if (entry.what === "item-placed" || entry.what === "item-placed-in-epic") {
		return {};
	}
	return { slice: entry.itemSlice, epic: entry.itemEpic };
}
