import { setTimeout as delay } from "node:timers/promises";
import { type Logger, messageOf } from "../logging/logger.ts";
import type { NextRound } from "./telegram-reader.ts";

// How long after a round of the reader that made no call, or whose call
// failed, the next one runs.
export const TELEGRAM_ROUND_WAIT = Temporal.Duration.from({ seconds: 5 });

// One round of reading, which a signal ends at once.
export interface Rounds {
	round(signal: AbortSignal): Promise<NextRound>;
}

export type ReaderLoopSetup = {
	readonly reader: Rounds;
	readonly wait: Temporal.Duration;
	readonly logger: Logger;
};

// Runs the reader's rounds one after another, each at once or the wait after
// the one before it, beside the sender's passes and not part of them: a round
// holds its call open far longer than a pass's wait. A round that throws is
// logged, and the next one comes after the wait. The wait runs on the
// process's own timers and does not keep the process alive.
export class ReaderLoop {
	readonly #reader: Rounds;
	readonly #wait: Temporal.Duration;
	readonly #logger: Logger;
	// Ends the loop that runs now, none while stopped.
	#stopping: AbortController | undefined;
	// Ends when the last loop begun has ended.
	#running: Promise<void> = Promise.resolve();

	constructor({ reader, wait, logger }: ReaderLoopSetup) {
		this.#reader = reader;
		this.#wait = wait;
		this.#logger = logger;
	}

	// Started while it runs, it goes on with the one loop it has. A loop
	// started anew after a stop waits for the loop before it to end.
	start(): void {
		if (this.#stopping !== undefined) {
			return;
		}
		const stopping = new AbortController();
		this.#stopping = stopping;
		this.#running = this.#running.then(() => this.#run(stopping.signal));
	}

	// A held call ends at once, and no round starts after it.
	stop(): void {
		this.#stopping?.abort();
		this.#stopping = undefined;
	}

	async #run(signal: AbortSignal): Promise<void> {
		while (!signal.aborted) {
			if ((await this.#roundSafely(signal)) === "after the wait") {
				await pause(this.#wait, signal);
			}
		}
	}

	async #roundSafely(signal: AbortSignal): Promise<NextRound> {
		try {
			return await this.#reader.round(signal);
		} catch (error) {
			this.#logger.log(
				`A round of reading from Telegram failed: ${messageOf(error)}`,
			);
			return "after the wait";
		}
	}
}

// Ends early, with no error, when the loop is stopped.
async function pause(
	wait: Temporal.Duration,
	signal: AbortSignal,
): Promise<void> {
	await delay(wait.total("milliseconds"), undefined, {
		signal,
		ref: false,
	}).catch(() => undefined);
}
