import type { RecordedEvent } from "./event.ts";
import { isRetrospectiveStarted } from "./retrospective-started.ts";

const BEFORE_ANY_RETROSPECTIVE = 0;

// The events of a project, and for each the number of the retrospective whose
// span it is in: the one started last at or before it. A takeover starts
// none, so a retrospective taken over has one span.
export class RetrospectiveSpans {
	readonly events: readonly RecordedEvent[];
	readonly #numbers: readonly number[];

	constructor(events: readonly RecordedEvent[]) {
		this.events = events;
		let current = BEFORE_ANY_RETROSPECTIVE;
		this.#numbers = events.map((event) => {
			if (isRetrospectiveStarted(event)) {
				current = event.details.retrospective;
			}
			return current;
		});
	}

	// The retrospective of the event at the position.
	numberAt(position: number): number {
		return this.#numbers[position] ?? BEFORE_ANY_RETROSPECTIVE;
	}

	isInSpanOf(retrospective: number, position: number): boolean {
		return this.numberAt(position) === retrospective;
	}
}
