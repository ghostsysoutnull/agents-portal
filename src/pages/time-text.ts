import { clockTimeOf } from "../clock-time.ts";
import { lengthBetween } from "../length-text.ts";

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

	// Written as every page writes a length of time.
	elapsedSince(time: string): string {
		return lengthBetween(time, this.#asOf.toString());
	}
}
