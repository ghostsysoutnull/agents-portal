import { clockTimeOf } from "../clock-time.ts";

// Writes the times of an answer for a human: as clock times of the given time
// zone, and as how long before the answer they were.
export class TimeText {
	readonly #timeZone: string;
	readonly #asOf: Temporal.Instant;
	readonly #dayOfAnswer: Temporal.PlainDate;

	constructor(timeZone: string, asOf: string) {
		this.#timeZone = timeZone;
		this.#asOf = Temporal.Instant.from(asOf);
		this.#dayOfAnswer = this.#asOf.toZonedDateTimeISO(timeZone).toPlainDate();
	}

	// HH:MM:SS, with the date before it when it is not the day of the answer.
	clockTime(time: string): string {
		const zoned = Temporal.Instant.from(time).toZonedDateTimeISO(
			this.#timeZone,
		);
		const clock = clockTimeOf(zoned);
		const day = zoned.toPlainDate();
		return day.equals(this.#dayOfAnswer) ? clock : `${day} ${clock}`;
	}

	ago(time: string): string {
		return `${this.elapsedSince(time)} ago`;
	}

	// Such as 12 s, 4 min or 2 h 5 min.
	elapsedSince(time: string): string {
		const { hours, minutes, seconds } = this.#durationSince(time);
		if (hours > 0) {
			return `${hours} h ${minutes} min`;
		}
		return minutes > 0 ? `${minutes} min` : `${seconds} s`;
	}

	// Claude Code's reports carry its own clock's times, which may be a little
	// ahead of the portal's: a time after the answer counts as no time ago.
	#durationSince(time: string): Temporal.Duration {
		const elapsed = Temporal.Instant.from(time).until(this.#asOf, {
			largestUnit: "hours",
			smallestUnit: "seconds",
			roundingMode: "trunc",
		});
		return elapsed.sign < 0 ? new Temporal.Duration() : elapsed;
	}
}
