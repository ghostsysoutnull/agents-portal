import type { RecordedEvent } from "./event.ts";

const SILENCE_LIMIT = Temporal.Duration.from({ minutes: 30 });

// Any event done by a session is a sign of life of that session.
export function sessionShownBy(event: RecordedEvent): number | undefined {
	return event.actor.kind === "session" ? event.actor.session : undefined;
}

// A session is found dead at this time if it shows no more signs of life.
export function foundDeadAt(
	lastSignOfLife: Temporal.Instant,
): Temporal.Instant {
	return lastSignOfLife.add(SILENCE_LIMIT);
}

export function isSilentTooLong(
	lastSignOfLife: Temporal.Instant,
	time: Temporal.Instant,
): boolean {
	return Temporal.Instant.compare(time, foundDeadAt(lastSignOfLife)) >= 0;
}
