import type { FeedEntry } from "./activity-answer.ts";
import { FeedSentences } from "./feed-sentences.ts";
import { type Html, html } from "./html.ts";
import type { TimeText } from "./time-text.ts";

// The feed of a project, newest first, one plain sentence for each entry.
export class FeedSection {
	readonly #times: TimeText;
	readonly #sentences: FeedSentences;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#sentences = new FeedSentences(project);
	}

	render(feed: readonly FeedEntry[]): Html {
		if (feed.length === 0) {
			return html`<h2>Feed</h2>
<p class="muted">Nothing has happened yet.</p>`;
		}
		return html`<h2>Feed</h2>
<table>
<thead><tr><th>Time</th><th>Session</th><th>What happened</th></tr></thead>
<tbody>${feed.map((entry) => this.#row(entry))}</tbody>
</table>`;
	}

	#row(entry: FeedEntry): Html {
		return html`<tr><td class="time">${this.#times.clockTime(entry.at)}</td><td>${entry.session ?? "an API caller"}</td><td>${this.#sentences.write(entry)}</td></tr>
`;
	}
}
