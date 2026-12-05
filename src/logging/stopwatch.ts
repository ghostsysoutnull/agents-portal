import type { Clock } from "../record/clock.ts";

// How long a call has taken so far, by the portal's clock.
export class Stopwatch {
	readonly #clock: Clock;
	readonly #startedAt: Temporal.Instant;

	constructor(clock: Clock) {
		this.#clock = clock;
		this.#startedAt = clock.now();
	}

	// Such as 3 ms.
	elapsed(): string {
		const elapsed = this.#startedAt.until(this.#clock.now());
		return `${Math.round(elapsed.total("milliseconds"))} ms`;
	}
}
