export const DEFAULT_SILENCE_LIMIT = Temporal.Duration.from({ minutes: 30 });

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
