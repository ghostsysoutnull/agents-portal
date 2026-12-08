import { FeedSentences } from "./feed-sentences.ts";
import { type Html, html } from "./html.ts";
import { whatHappenedMark } from "./marks.ts";
import { saidLineOf } from "./said-line.ts";
import type { TimeText } from "./time-text.ts";
import { entryWhoText } from "./who-text.ts";
import type { StartedWorkItem } from "./work-answer.ts";

// The cell "Last thing that happened" of a work item under way: how long ago,
// who, the mark of the feed and the sentence the work item's own History
// writes, which leaves the work item out, then the first words of what was
// said. It has no place: the row's first cell says where the work item is.
export class LastHappenedCell {
	readonly #times: TimeText;
	readonly #project: string;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#project = project;
	}

	write({ id, last }: StartedWorkItem): Html {
		const sentences = new FeedSentences(this.#project, id);
		return html`<td><span class="time">${this.#times.ago(last.at)}</span> <span class="muted">·</span> ${entryWhoText(this.#project, last)} ${whatHappenedMark(last.what)} ${sentences.write(last)}${saidLineOf(last)}</td>`;
	}
}
