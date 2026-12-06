import { clockTimeOf } from "../clock-time.ts";
import type { Clock } from "../record/clock.ts";
import type { LogOutput } from "./log-output.ts";
import { Stopwatch } from "./stopwatch.ts";

export type LoggerSetup = {
	readonly output: LogOutput;
	readonly clock: Clock;
	// The lines start with the clock time of this time zone.
	readonly timeZone: string;
};

// Writes the portal's log lines, each with the time it was written.
export class Logger {
	readonly #output: LogOutput;
	readonly #clock: Clock;
	readonly #timeZone: string;

	constructor({ output, clock, timeZone }: LoggerSetup) {
		this.#output = output;
		this.#clock = clock;
		this.#timeZone = timeZone;
	}

	log(line: string): void {
		const now = this.#clock.now().toZonedDateTimeISO(this.#timeZone);
		this.#output.print(`${clockTimeOf(now)} ${line}`);
	}

	startStopwatch(): Stopwatch {
		return new Stopwatch(this.#clock);
	}
}

// An error with where it came from, for a fault's line.
export function stackOf(error: unknown): string {
	return error instanceof Error
		? (error.stack ?? error.message)
		: String(error);
}

// An error's message alone, for a line that names what failed.
export function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
