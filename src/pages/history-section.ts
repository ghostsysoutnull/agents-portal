import { EDITED_FIELDS, type FeedEntry } from "./activity-answer.ts";
import { FeedSentences } from "./feed-sentences.ts";
import { type Html, html } from "./html.ts";
import type { HistoryEvent } from "./item-answer.ts";
import type { TimeText } from "./time-text.ts";
import { whoText } from "./who-text.ts";

// A work item's history, oldest first: each event as the feed tells it, with
// the work item itself going without saying.
export class HistorySection {
	readonly #times: TimeText;
	readonly #sentences: FeedSentences;

	constructor(times: TimeText, project: string, item: string) {
		this.#times = times;
		this.#sentences = new FeedSentences(project, item);
	}

	render(history: readonly HistoryEvent[]): Html {
		return html`<h2>History</h2>
<table>
<thead><tr><th>Time</th><th>Who</th><th>What happened</th></tr></thead>
<tbody>${history.map((event) => this.#rows(event))}</tbody>
</table>`;
	}

	#rows(event: HistoryEvent): Html[] {
		return feedEntriesOf(event).map(
			(entry) =>
				html`<tr><td class="time">${this.#times.clockTime(event.at)}</td><td>${whoText(event.actor)}</td><td>${this.#sentences.write(entry)}</td></tr>
`,
		);
	}
}

// As the feed lists them. A finding recorded as rejected is listed once, by
// its finding-rejected event, added with it: a fault always counts against
// someone.
function feedEntriesOf(event: HistoryEvent): FeedEntry[] {
	const { at, actor } = event;
	const by = actor.kind === "session" ? { at, session: actor.session } : { at };
	switch (event.kind) {
		case "item-created": {
			const what =
				event.details.kind === "defect" ? "defect-filed" : "item-created";
			return [{ ...by, what, item: event.details.item }];
		}
		case "finding-recorded":
			return event.details.countsAgainst === undefined
				? []
				: [{ ...by, what: event.kind, item: event.details.item }];
		case "item-edited": {
			const { details } = event;
			const changed = EDITED_FIELDS.filter((field) => field in details);
			return [{ ...by, what: event.kind, item: details.item, changed }];
		}
		case "cause-recorded":
			return [{ ...by, what: event.kind, ...event.details }];
		case "item-placed":
			return [{ ...by, what: event.kind, ...event.details }];
		default:
			return [{ ...by, what: event.kind, item: event.details.item }];
	}
}
