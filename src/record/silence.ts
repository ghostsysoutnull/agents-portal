import type { RecordedEvent } from "./event.ts";

export const DEFAULT_SILENCE_LIMIT = Temporal.Duration.from({ minutes: 30 });

// Any event done by a session is a sign of life of that session, but the
// measure of its tool call: the call's own sign of life came before it, or the
// call was refused before it and leaves a dead session dead.
export function sessionShownBy(event: RecordedEvent): number | undefined {
	if (event.actor.kind !== "session" || event.kind === "tool-call-measured") {
		return undefined;
	}
	return event.actor.session;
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
