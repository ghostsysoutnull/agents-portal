import type { FeedEntry } from "./activity-answer.ts";
import { type FeedGroup, feedGroupsOf } from "./feed-groups.ts";
import { FeedSentences } from "./feed-sentences.ts";
import { type Html, html } from "./html.ts";
import { whatHappenedMark } from "./marks.ts";
import type { TimeText } from "./time-text.ts";
import { workItemLink } from "./work-item-link.ts";

// The feed of a project, newest first, one plain sentence for each entry,
// after a mark for what happened. Lines that follow one another about one
// work item stand under a heading that names it, and leave it out.
export class FeedSection {
	readonly #times: TimeText;
	readonly #project: string;
	readonly #sentences: FeedSentences;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#project = project;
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
<tbody>${feedGroupsOf(feed).map((group) => this.#group(group))}</tbody>
</table>`;
	}

	#group({ heading, entries }: FeedGroup): Html {
		if (heading === undefined) {
			return html`${entries.map((entry) => this.#row(entry, this.#sentences))}`;
		}
		const sentences = new FeedSentences(this.#project, heading.item);
		return html`<tr class="group-heading"><td colspan="3">${workItemLink(this.#project, heading.item)} ${heading.itemTitle ?? ""}</td></tr>
${entries.map((entry) => this.#row(entry, sentences))}`;
	}

	#row(entry: FeedEntry, sentences: FeedSentences): Html {
		return html`<tr><td class="time">${this.#times.clockTime(entry.at)}</td><td>${entry.session ?? "an API caller"}</td><td>${whatHappenedMark(entry.what)} ${sentences.write(entry)}</td></tr>
`;
	}
}
