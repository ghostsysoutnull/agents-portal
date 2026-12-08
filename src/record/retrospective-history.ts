import {
	type FeedEntry,
	sessionEntry,
	sortingEntry,
	stateSetEntry,
	suggestionMadeEntry,
} from "./activity-feed.ts";
import type { RecordedEvent } from "./event.ts";
import type { RetrospectiveSpans } from "./retrospective-spans.ts";
import { namesWorkItem } from "./work-items.ts";

// An event of the retrospective's work item, as the Item page has it, or the
// feed's entry of one of the retrospective's four kinds of event.
export type RetrospectiveHistoryEntry = RecordedEvent | FeedEntry;

// Oldest first: the events of the retrospective's work item, and the kinds
// made, the findings sorted and the suggestions made and judged in its span.
export function historyOfRetrospective(
	retrospective: number,
	item: string,
	spans: RetrospectiveSpans,
): RetrospectiveHistoryEntry[] {
	return spans.events.flatMap<RetrospectiveHistoryEntry>((event, position) => {
		if (namesWorkItem(event, item)) {
			return [event];
		}
		return spans.isInSpanOf(retrospective, position) ? entryOf(event) : [];
	});
}

// A kind made has no entry in the feed, so it has one of its own.
function entryOf(event: RecordedEvent): FeedEntry[] {
	switch (event.kind) {
		case "kind-created":
			return [{ ...sessionEntry(event, event.kind), name: event.details.name }];
		case "findings-sorted":
			return [sortingEntry(event)];
		case "suggestion-made":
			return [suggestionMadeEntry(event)];
		case "suggestion-state-set":
			return [stateSetEntry(event)];
		default:
			return [];
	}
}
