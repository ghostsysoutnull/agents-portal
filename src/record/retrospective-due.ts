import type { RecordedEvent } from "./event.ts";
import {
	isRetrospectiveStarted,
	type RetrospectiveStartedEvent,
} from "./retrospective-started.ts";

export const WORK_ITEMS_FINISHED_WHEN_DUE = 10;
export const DEFECTS_WITH_CAUSE_WHEN_DUE = 1;

// Each count is present only when its sign alone would make one due.
export type RetrospectiveDue = {
	readonly finished?: number;
	readonly causes?: number;
	// The number of the newest retrospective, absent when there is none.
	readonly since?: number;
};

type SignEvent = Extract<
	RecordedEvent,
	{ kind: "item-finished" | "cause-recorded" }
>;

// Counts the signs after the mark, by the log's order: the newest
// retrospective's start, or the project's start when there is none. The work
// item of any retrospective counts in neither sign. Whether one is under way
// is for the caller to know.
export function findDueIn(
	events: readonly RecordedEvent[],
): RetrospectiveDue | undefined {
	const starts = events.filter(isRetrospectiveStarted);
	const mark = starts.at(-1);
	const counted = eventsAfter(events, mark);
	const retrospectiveItems = new Set(starts.map(({ details }) => details.item));
	const signs = {
		finished: countWorkItems(counted, "item-finished", retrospectiveItems),
		causes: countWorkItems(counted, "cause-recorded", retrospectiveItems),
	};
	return dueOf(signs, mark?.details.retrospective);
}

function eventsAfter(
	events: readonly RecordedEvent[],
	mark: RetrospectiveStartedEvent | undefined,
): readonly RecordedEvent[] {
	return mark === undefined ? events : events.slice(events.indexOf(mark) + 1);
}

function countWorkItems(
	events: readonly RecordedEvent[],
	kind: SignEvent["kind"],
	leftOut: ReadonlySet<string>,
): number {
	const items = events
		.filter((event): event is SignEvent => event.kind === kind)
		.map(({ details }) => details.item)
		.filter((item) => !leftOut.has(item));
	return new Set(items).size;
}

function dueOf(
	{ finished, causes }: { readonly finished: number; readonly causes: number },
	since: number | undefined,
): RetrospectiveDue | undefined {
	const finishedHolds = finished >= WORK_ITEMS_FINISHED_WHEN_DUE;
	const causesHold = causes >= DEFECTS_WITH_CAUSE_WHEN_DUE;
	if (!finishedHolds && !causesHold) {
		return undefined;
	}
	return {
		...(finishedHolds ? { finished } : {}),
		...(causesHold ? { causes } : {}),
		...(since === undefined ? {} : { since }),
	};
}
