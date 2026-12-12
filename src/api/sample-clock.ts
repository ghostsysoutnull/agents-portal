import type { Clock } from "../record/clock.ts";

// When the sample portal's scenario starts.
export const SAMPLE_START = Temporal.Instant.from("2026-01-01T00:00:00Z");

const CALL_STEP = Temporal.Duration.from({ seconds: 1 });

// The sample portal's days and weeks are those of UTC, on every machine.
const SAMPLE_TIME_ZONE = "UTC";

// The time of a call of the scenario, by its place in the list from 0.
export function callTimeOf(place: number): Temporal.Instant {
	return SAMPLE_START.add({ seconds: CALL_STEP.seconds * place });
}

// The sample portal's clock: fixed, so that its answers are the same each
// time the portal starts. It moves on one second with each call, and not
// within one.
export class SampleClock implements Clock {
	readonly timeZone = SAMPLE_TIME_ZONE;
	#calls = 0;

	now(): Temporal.Instant {
		return callTimeOf(this.#calls);
	}

	moveOn(): void {
		this.#calls += 1;
	}
}
