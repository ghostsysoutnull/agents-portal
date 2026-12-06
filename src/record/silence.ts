export const DEFAULT_SILENCE_LIMIT = Temporal.Duration.from({ minutes: 30 });

export class Silence {
	readonly #limit: Temporal.Duration;
	readonly #limitNanoseconds: bigint;

	constructor(limit: Temporal.Duration = DEFAULT_SILENCE_LIMIT) {
		this.#limit = limit;
		this.#limitNanoseconds = BigInt(limit.total("nanoseconds"));
	}

	foundDeadAt(lastSignOfLife: Temporal.Instant): Temporal.Instant {
		return lastSignOfLife.add(this.#limit);
	}

	isSilentTooLong(
		lastSignOfLife: Temporal.Instant,
		time: Temporal.Instant,
	): boolean {
		return (
			time.epochNanoseconds - lastSignOfLife.epochNanoseconds >=
			this.#limitNanoseconds
		);
	}
}
