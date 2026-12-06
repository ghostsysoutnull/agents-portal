import { type Logger, messageOf } from "../logging/logger.ts";
import type { Refusal } from "./telegram-api.ts";

// The log's lines of what became of the messages for what happens. That a
// project does not reach Telegram is logged once, until it is reached again;
// this is kept in memory, and starts anew with the portal. No line holds the
// bot's key or the address of a call.
export class SendingLog {
	readonly #logger: Logger;
	readonly #notReached = new Set<string>();

	constructor(logger: Logger) {
		this.#logger = logger;
	}

	reached(project: string): void {
		if (this.#notReached.delete(project)) {
			this.#logger.log(`Telegram is reached again for ${project}`);
		}
	}

	notReached(project: string): void {
		if (!this.#notReached.has(project)) {
			this.#logger.log(`Telegram was not reached for ${project}`);
		}
		this.#notReached.add(project);
	}

	refused(project: string, { errorCode, description }: Refusal): void {
		this.#logger.log(
			`Telegram refused the message for ${project}: ${errorCode} ${description}`,
		);
	}

	passFailed(project: string, error: unknown): void {
		this.#logger.log(
			`The pass for Telegram failed for ${project}: ${messageOf(error)}`,
		);
	}
}
