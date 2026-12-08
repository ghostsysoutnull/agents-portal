import { EDITED_FIELDS, type FeedEntry } from "./activity-answer.ts";
import { FeedSentences } from "./feed-sentences.ts";
import { type Html, html } from "./html.ts";
import type { HistoryEvent } from "./item-answer.ts";
import { panel } from "./panel.ts";
import type { TimeText } from "./time-text.ts";
import { entryWhoText, whoText } from "./who-text.ts";

// One line of the history: when, who, and what happened as the feed tells it.
type HistoryLine = {
	readonly at: string;
	readonly who: Html;
	readonly entry: FeedEntry;
};

// Lines that follow one another and are shown as one row.
type HistoryRun = readonly [HistoryLine, ...HistoryLine[]];

type SentenceForSeveral = (count: number) => string;

// The sentences that fold when they follow themselves, by the same who, each
// with its sentence for several. Any other is never folded.
const FOLDED_SENTENCES: ReadonlyMap<FeedEntry["what"], SentenceForSeveral> =
	new Map<FeedEntry["what"], SentenceForSeveral>([
		["note-added", (count) => `added ${count} notes`],
		["finding-recorded", (count) => `recorded ${count} findings`],
		["finding-rejected", (count) => `rejected ${count} findings`],
		["finding-withdrawn", (count) => `withdrew ${count} findings`],
	]);

// An event of the work item's history, or an entry the feed would tell, such
// as one of a retrospective's kinds of event, which has no event here.
export type HistoryItem = HistoryEvent | FeedEntry;

// A work item's history, oldest first: each event as the feed tells it, with
// the work item itself going without saying. A run of notes or of findings is
// one row.
export class HistorySection {
	readonly #times: TimeText;
	readonly #project: string;
	readonly #sentences: FeedSentences;

	constructor(times: TimeText, project: string, item: string) {
		this.#times = times;
		this.#project = project;
		this.#sentences = new FeedSentences(project, item);
	}

	render(history: readonly HistoryItem[]): Html {
		return panel(
			html`History`,
			html`<table class="narrow">
<thead><tr><th>Time</th><th>Who</th><th>What happened</th></tr></thead>
<tbody>${runsOf(linesOf(this.#project, history)).map((run) => this.#row(run))}</tbody>
</table>`,
		);
	}

	#row(run: HistoryRun): Html {
		const [first] = run;
		return html`<tr><td class="time">${this.#times.clockTime(first.at)}</td><td>${first.who}</td><td>${this.#sentenceOf(run)}</td></tr>
`;
	}

	// A run of several reads as its sentence for several, then until the clock
	// time of its last line, when that reads otherwise than its first.
	#sentenceOf(run: HistoryRun): Html {
		const [first] = run;
		const several = FOLDED_SENTENCES.get(first.entry.what);
		if (run.length === 1 || several === undefined) {
			return this.#sentences.write(first.entry);
		}
		const firstTime = this.#times.clockTime(first.at);
		const lastTime = this.#times.clockTime((run.at(-1) ?? first).at);
		const until =
			lastTime === firstTime
				? html``
				: html` <span class="muted">until <span class="time">${lastTime}</span></span>`;
		return html`${several(run.length)}${until}`;
	}
}

function linesOf(
	project: string,
	history: readonly HistoryItem[],
): HistoryLine[] {
	return history.flatMap((item) =>
		"what" in item
			? [{ at: item.at, who: entryWhoText(project, item), entry: item }]
			: feedEntriesOf(item).map((entry) => ({
					at: item.at,
					who: whoText(project, item.actor),
					entry,
				})),
	);
}

// Each line starts a run of its own, unless it folds into the run before it.
function runsOf(lines: readonly HistoryLine[]): HistoryRun[] {
	const runs: [HistoryLine, ...HistoryLine[]][] = [];
	for (const line of lines) {
		const run = runs.at(-1);
		if (run !== undefined && foldsInto(line, run)) {
			run.push(line);
		} else {
			runs.push([line]);
		}
	}
	return runs;
}

function foldsInto(line: HistoryLine, [first]: HistoryRun): boolean {
	return (
		FOLDED_SENTENCES.has(line.entry.what) &&
		line.entry.what === first.entry.what &&
		line.who.toString() === first.who.toString()
	);
}

// As the feed lists them. A finding recorded as rejected is listed once, by
// its finding-rejected event, added with it: a fault counts against someone,
// and a finding for later concerns a work item. The record's feed has the same
// rule in isRecordedAsRejected of activity-feed.ts: the pages read no type of
// the record, so each layer has its own.
function isRecordedAsRejected({
	countsAgainst,
	forLater,
}: {
	readonly countsAgainst?: string;
	readonly forLater?: string;
}): boolean {
	return countsAgainst === undefined && forLater === undefined;
}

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
			return isRecordedAsRejected(event.details)
				? []
				: [{ ...by, what: event.kind, item: event.details.item }];
		case "item-edited": {
			const { details } = event;
			const changed = EDITED_FIELDS.filter((field) => field in details);
			return [{ ...by, what: event.kind, item: details.item, changed }];
		}
		case "cause-recorded":
			return [{ ...by, what: event.kind, ...event.details }];
		// Two cases, for the type of an entry follows its kind.
		case "item-placed":
			return [{ ...by, what: event.kind, ...event.details }];
		case "item-placed-in-epic":
			return [{ ...by, what: event.kind, ...event.details }];
		default:
			return [{ ...by, what: event.kind, item: event.details.item }];
	}
}
