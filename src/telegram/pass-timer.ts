import { type Logger, messageOf } from "../logging/logger.ts";

// How long after a pass of the sender has ended the next one runs.
export const TELEGRAM_PASS_WAIT = Temporal.Duration.from({ seconds: 5 });

export type PassTimerSetup = {
	readonly pass: () => Promise<void>;
	readonly wait: Temporal.Duration;
	readonly logger: Logger;
};

// Runs a pass again and again, each the wait after the one before it has
// ended, so that no two passes run at one time. A pass that throws is logged,
// and the next one still comes. The timer does not keep the process alive.
export class PassTimer {
	readonly #pass: () => Promise<void>;
	readonly #wait: Temporal.Duration;
	readonly #logger: Logger;
	#timeout: NodeJS.Timeout | undefined;
	// The number of the chain of passes that runs now, none while stopped.
	#chain: number | undefined;
	#chainsStarted = 0;
	// Ends when the last pass begun has ended.
	#passing: Promise<void> = Promise.resolve();

	constructor({ pass, wait, logger }: PassTimerSetup) {
		this.#pass = pass;
		this.#wait = wait;
		this.#logger = logger;
	}

	// Started while it runs, it goes on with the one chain of passes it has.
	start(): void {
		if (this.#chain !== undefined) {
			return;
		}
		this.#chainsStarted += 1;
		this.#chain = this.#chainsStarted;
		this.#runAfterWait(this.#chain);
	}

	// A pass that is running finishes, and no other starts.
	stop(): void {
		this.#chain = undefined;
		clearTimeout(this.#timeout);
	}

	#runAfterWait(chain: number): void {
		this.#timeout = setTimeout(
			() => this.#runAndGoOn(chain),
			this.#wait.total("milliseconds"),
		);
		this.#timeout.unref();
	}

	// A pass of a chain started anew after a stop waits for the pass of the
	// chain before it to end.
	async #runAndGoOn(chain: number): Promise<void> {
		this.#passing = this.#passing.then(() => this.#runSafely());
		await this.#passing;
		if (this.#chain === chain) {
			this.#runAfterWait(chain);
		}
	}

	async #runSafely(): Promise<void> {
		try {
			await this.#pass();
		} catch (error) {
			this.#logger.log(`The pass for Telegram failed: ${messageOf(error)}`);
		}
	}
}
