import type { RecordedEvent, WorkItemKind } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { handoffsIn } from "./handoffs.ts";
import { notesByWorkItemIn } from "./notes.ts";
import { getProjectIn } from "./projects.ts";
import { linesOf, type SearchedText, SearchWords } from "./search-words.ts";
import {
	isNarrowedTo,
	type WorkItem,
	type WorkItemNarrowing,
	type WorkItemStatus,
	workItemsIn,
} from "./work-items.ts";

// The most matches one search answers.
const MATCHES_SHOWN = 20;

export type WorkItemPart = "title" | "description" | "note";

export type HandoffPart = "done" | "left" | "learned";

// A text to search the work items of a project with.
type TextFilter = {
	readonly project: string;
	readonly text: string;
};

// With a kind or a status, only the work items of it are searched, and no
// handoff. The archived work items are searched only when their status is
// asked for.
export type SearchQuery = TextFilter & WorkItemNarrowing;

export type WorkItemMatch = {
	readonly item: string;
	readonly kind: WorkItemKind;
	readonly status: WorkItemStatus;
	readonly title: string;
	readonly where: WorkItemPart;
	readonly line: string;
};

export type HandoffMatch = {
	readonly session: number;
	readonly at: Temporal.Instant;
	readonly where: HandoffPart;
	readonly line: string;
};

export type SearchMatch = WorkItemMatch | HandoffMatch;

export type SearchAnswer = {
	readonly matches: readonly SearchMatch[];
	// The matches beyond those answered.
	readonly notShown: number;
};

// A work item and its texts, in the order a search looks at them.
type SearchedWorkItem = {
	readonly workItem: WorkItem;
	readonly texts: readonly SearchedText<WorkItemPart>[];
};

// Finds the lines of a project's work items, notes and handoffs that hold
// every word of a text. Each answer reads the project's log once.
export class Search {
	readonly #log: EventLog;

	constructor(log: EventLog) {
		this.#log = log;
	}

	// The work items' matches in the order created, then the handoffs', newest
	// first, capped.
	find(query: SearchQuery): SearchAnswer {
		const events = this.#getEventsOf(query.project);
		const words = new SearchWords(query.text);
		const matches = [
			...workItemMatchesIn(events, query, words),
			...handoffMatchesIn(events, query, words),
		];
		return {
			matches: matches.slice(0, MATCHES_SHOWN),
			notShown: Math.max(0, matches.length - MATCHES_SHOWN),
		};
	}

	// Whole work items, in the order created, and not capped.
	findWorkItems(query: SearchQuery): readonly WorkItem[] {
		const words = new SearchWords(query.text);
		return searchedWorkItemsIn(this.#getEventsOf(query.project))
			.filter(({ workItem }) => isNarrowedTo(workItem, query))
			.filter(({ texts }) => words.findLine(texts) !== undefined)
			.map(({ workItem }) => workItem);
	}

	#getEventsOf(project: string): readonly RecordedEvent[] {
		const events = this.#log.getEvents(project);
		getProjectIn(events, project);
		return events;
	}
}

function workItemMatchesIn(
	events: readonly RecordedEvent[],
	query: SearchQuery,
	words: SearchWords,
): WorkItemMatch[] {
	return searchedWorkItemsIn(events)
		.filter(({ workItem }) => isNarrowedTo(workItem, query))
		.flatMap(({ workItem, texts }) => {
			const found = words.findLine(texts);
			return found === undefined ? [] : [{ ...matchOf(workItem), ...found }];
		});
}

function matchOf({ id, kind, status, title }: WorkItem) {
	return { item: id, kind, status, title };
}

function handoffMatchesIn(
	events: readonly RecordedEvent[],
	{ kind, status }: SearchQuery,
	words: SearchWords,
): HandoffMatch[] {
	if (kind !== undefined || status !== undefined) {
		return [];
	}
	return handoffsIn(events)
		.reverse()
		.flatMap(({ session, at, done, left, learned }) => {
			const found = words.findLine<HandoffPart>([
				{ where: "done", lines: linesOf(done) },
				{ where: "left", lines: linesOf(left) },
				{ where: "learned", lines: linesOf(learned) },
			]);
			return found === undefined ? [] : [{ session, at, ...found }];
		});
}

// A title is one line. The notes are oldest first.
function searchedWorkItemsIn(
	events: readonly RecordedEvent[],
): SearchedWorkItem[] {
	const notes = notesByWorkItemIn(events);
	return workItemsIn(events).map((workItem) => ({
		workItem,
		texts: [
			{ where: "title", lines: [workItem.title] },
			{ where: "description", lines: linesOf(workItem.description) },
			...(notes.get(workItem.id) ?? []).map((note) => ({
				where: "note" as const,
				lines: linesOf(note.text),
			})),
		],
	}));
}
