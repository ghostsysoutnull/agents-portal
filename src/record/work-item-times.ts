import type { RecordedEvent } from "./event.ts";
import { isBefore } from "./is-before.ts";
import { Stretches } from "./stretches.ts";
import { UnknownWorkItemError } from "./unknown-work-item-error.ts";
import type { UsageOnItems } from "./usage-on-items.ts";
import type { WorkItem } from "./work-items.ts";
import type { WorkReading } from "./work-reading.ts";
import type { ClaimedTime, WorkTimes } from "./work-times.ts";

// Elapsed time is there only once the work item is done. A defect has lived
// from when its cause was marked done to when it was created, so only one
// whose cause was done by then has a life.
export type WorkItemTime = ClaimedTime & {
	readonly elapsedMs?: number;
	readonly livedMs?: number;
};

// What the rows of one answer are worked out from: the work items of the whole
// project, the time of each and the usage on each.
export type WorkItemsReading = {
	readonly workItems: readonly WorkItem[];
	readonly times: WorkItemTimes;
	readonly usage: UsageOnItems;
};

// Works the time of the work items out from one reading of the work, given
// the work items, for the cause of each defect. When each work item was made
// and finished is read from the events once, and so is the rest.
export class WorkItemTimes {
	readonly #events: readonly RecordedEvent[];
	readonly #workItems: ReadonlyMap<string, WorkItem>;
	readonly #times: WorkTimes;
	#createdAt: ReadonlyMap<string, Temporal.Instant> | undefined;
	#finishedAt: ReadonlyMap<string, Temporal.Instant> | undefined;

	constructor(
		work: WorkReading,
		workItems: readonly WorkItem[],
		times: WorkTimes,
	) {
		this.#events = work.events;
		this.#workItems = new Map(
			workItems.map((workItem) => [workItem.id, workItem]),
		);
		this.#times = times;
	}

	getOf(item: string): WorkItemTime {
		const createdAt = this.getCreatedAt(item);
		const finishedAt = this.#findFinishedAt(item);
		const livedMs = this.#findLivedMs(item, createdAt);
		return {
			...this.#times.getOnWorkItem(item),
			...(finishedAt === undefined
				? {}
				: { elapsedMs: lengthOf(createdAt, finishedAt) }),
			...(livedMs === undefined ? {} : { livedMs }),
		};
	}

	getCreatedAt(item: string): Temporal.Instant {
		this.#createdAt ??= firstTimesOf(this.#events, "item-created");
		const createdAt = this.#createdAt.get(item);
		if (createdAt === undefined) {
			throw new UnknownWorkItemError(item);
		}
		return createdAt;
	}

	#findFinishedAt(item: string): Temporal.Instant | undefined {
		this.#finishedAt ??= firstTimesOf(this.#events, "item-finished");
		return this.#finishedAt.get(item);
	}

	#findLivedMs(
		defect: string,
		createdAt: Temporal.Instant,
	): number | undefined {
		const cause = this.#workItems.get(defect)?.cause;
		const causeDoneAt =
			cause === undefined ? undefined : this.#findFinishedAt(cause);
		return causeDoneAt !== undefined && !isBefore(createdAt, causeDoneAt)
			? lengthOf(causeDoneAt, createdAt)
			: undefined;
	}
}

// When the first event of the kind that names each work item was recorded.
function firstTimesOf(
	events: readonly RecordedEvent[],
	kind: "item-created" | "item-finished",
): ReadonlyMap<string, Temporal.Instant> {
	const times = new Map<string, Temporal.Instant>();
	for (const event of events) {
		if (event.kind === kind && !times.has(event.details.item)) {
			times.set(event.details.item, event.at);
		}
	}
	return times;
}

function lengthOf(from: Temporal.Instant, to: Temporal.Instant): number {
	return new Stretches([{ from, to }]).lengthMs();
}
