import type { RecordedEvent } from "./event.ts";

export const DEFAULT_SILENCE_LIMIT = Temporal.Duration.from({ minutes: 30 });

// Any event done by a session is a sign of life of that session.
export function sessionShownBy(event: RecordedEvent): number | undefined {
	return event.actor.kind === "session" ? event.actor.session : undefined;
}

export class Silence {
	readonly #limit: Temporal.Duration;

	constructor(limit: Temporal.Duration = DEFAULT_SILENCE_LIMIT) {
		this.#limit = limit;
	}

	foundDeadAt(lastSignOfLife: Temporal.Instant): Temporal.Instant {
		return lastSignOfLife.add(this.#limit);
	}

	isSilentTooLong(
		lastSignOfLife: Temporal.Instant,
		time: Temporal.Instant,
	): boolean {
		return (
			Temporal.Instant.compare(time, this.foundDeadAt(lastSignOfLife)) >= 0
		);
	}
}
