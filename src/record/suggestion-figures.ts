import type { RecordedEvent } from "./event.ts";
import type { FaultKindsReading } from "./fault-kinds-reading.ts";
import { isRetrospectiveStarted } from "./retrospective-started.ts";

// How many of the work items finished before a suggestion took effect its
// figure counts, the newest.
export const WORK_ITEMS_COUNTED_BEFORE = 10;

// Counts, never a rate: the text divides.
export type SuggestionFigure = {
	readonly before: {
		readonly workItems: number;
		readonly findings: number;
	};
	readonly after: {
		readonly workItems: number;
		readonly findings: number;
		readonly unsorted: number;
	};
};

type Finish = { readonly item: string; readonly position: number };

// The figures of suggestions, from one read of a project's events. A position
// is an event's place in the log's order. The work items of every
// retrospective are left out of both parts.
export class SuggestionFigures {
	readonly #kinds: FaultKindsReading;
	// In the log's order.
	readonly #finishes: readonly Finish[];
	readonly #firstClaims: ReadonlyMap<string, number>;

	constructor(events: readonly RecordedEvent[], kinds: FaultKindsReading) {
		const retrospectiveItems = new Set(
			events.filter(isRetrospectiveStarted).map(({ details }) => details.item),
		);
		this.#kinds = kinds;
		this.#finishes = finishesIn(events).filter(
			({ item }) => !retrospectiveItems.has(item),
		);
		this.#firstClaims = firstClaimsIn(events);
	}

	// The findings under the kind on the last work items finished before the
	// suggestion took effect, and on those first claimed after it. A work item
	// claimed before and finished after is in neither part.
	figureOf(kind: number, tookEffectAt: number): SuggestionFigure {
		const before = this.#findFinishedBefore(tookEffectAt);
		const after = this.#findFirstClaimedAfter(tookEffectAt);
		return {
			before: {
				workItems: before.size,
				findings: this.#kinds.countUnderKind(kind, before),
			},
			after: {
				workItems: after.size,
				findings: this.#kinds.countUnderKind(kind, after),
				unsorted: this.#kinds.countUnsorted(after),
			},
		};
	}

	#findFinishedBefore(position: number): ReadonlySet<string> {
		const items = this.#finishes
			.filter((finish) => finish.position < position)
			.map(({ item }) => item);
		return new Set(items.slice(-WORK_ITEMS_COUNTED_BEFORE));
	}

	#findFirstClaimedAfter(position: number): ReadonlySet<string> {
		const items = this.#finishes
			.map(({ item }) => item)
			.filter((item) => {
				const firstClaim = this.#firstClaims.get(item);
				return firstClaim !== undefined && firstClaim > position;
			});
		return new Set(items);
	}
}

function finishesIn(events: readonly RecordedEvent[]): Finish[] {
	return events.flatMap((event, position) =>
		event.kind === "item-finished"
			? [{ item: event.details.item, position }]
			: [],
	);
}

function firstClaimsIn(events: readonly RecordedEvent[]): Map<string, number> {
	const firstClaims = new Map<string, number>();
	for (const [position, event] of events.entries()) {
		if (event.kind === "item-claimed" && !firstClaims.has(event.details.item)) {
			firstClaims.set(event.details.item, position);
		}
	}
	return firstClaims;
}
