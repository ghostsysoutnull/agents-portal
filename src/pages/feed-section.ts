import type { ActivityEntry } from "./activity-answer.ts";
import { FeedCells } from "./feed-cells.ts";
import { type Html, html } from "./html.ts";
import { whatHappenedColour } from "./marks.ts";
import { panel } from "./panel.ts";
import type { TimeText } from "./time-text.ts";

// What a feed with no entry reads.
export const NOTHING_HAPPENED = html`<p class="muted">Nothing has happened yet.</p>`;

// The feed of a project, newest first, one row for each entry, with a stripe
// at its left edge in the colour of what happened.
export class FeedSection {
	readonly #cells: FeedCells;

	constructor(times: TimeText, project: string) {
		this.#cells = new FeedCells(times, project);
	}

	render(feed: readonly ActivityEntry[]): Html {
		if (feed.length === 0) {
			return panel(html`Feed`, NOTHING_HAPPENED);
		}
		return panel(
			html`Feed`,
			html`<table class="feed">
<thead><tr><th>Time</th><th>Who</th><th>What happened</th></tr></thead>
<tbody>${feed.map((entry) => this.#row(entry))}</tbody>
</table>`,
		);
	}

	#row(entry: ActivityEntry): Html {
		const cells = this.#cells;
		return html`<tr class="strip-${whatHappenedColour(entry.what)}">${cells.timeCell(entry)}${cells.whoAndWhatCells(entry)}</tr>
`;
	}
}
