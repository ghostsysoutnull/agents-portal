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

// An event of one of the two signs: a work item finished, or a defect that
// got its cause.
export type SignEvent = Extract<
	RecordedEvent,
	{ kind: "item-finished" | "cause-recorded" }
>;

// Counts the signs after the mark: the newest retrospective's start, or the
// project's start when there is none. Whether one is under way is for the
// caller to know.
export function findDueIn(
	events: readonly RecordedEvent[],
): RetrospectiveDue | undefined {
	const mark = events.filter(isRetrospectiveStarted).at(-1);
	const signEvents = signEventsAfter(events, mark);
	const signs = {
		finished: countWorkItems(signEvents, "item-finished"),
		causes: countWorkItems(signEvents, "cause-recorded"),
	};
	return dueOf(signs, mark?.details.retrospective);
}

// The events of the signs after a retrospective's start, by the log's order,
// or all of them when there is no start. The work item of any retrospective
// counts in neither sign.
export function signEventsAfter(
	events: readonly RecordedEvent[],
	start: RetrospectiveStartedEvent | undefined,
): SignEvent[] {
	const retrospectiveItems = new Set(
		events.filter(isRetrospectiveStarted).map(({ details }) => details.item),
	);
	return eventsAfter(events, start)
		.filter(isSignEvent)
		.filter(({ details }) => !retrospectiveItems.has(details.item));
}

function eventsAfter(
	events: readonly RecordedEvent[],
	start: RetrospectiveStartedEvent | undefined,
): readonly RecordedEvent[] {
	return start === undefined ? events : events.slice(events.indexOf(start) + 1);
}

function isSignEvent(event: RecordedEvent): event is SignEvent {
	return event.kind === "item-finished" || event.kind === "cause-recorded";
}

function countWorkItems(
	signEvents: readonly SignEvent[],
	kind: SignEvent["kind"],
): number {
	const items = signEvents
		.filter((event) => event.kind === kind)
		.map(({ details }) => details.item);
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
