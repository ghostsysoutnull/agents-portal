import type { Logger } from "../logging/logger.ts";
import { readingFailedLine, replyNotTakenLine } from "./call-failure-lines.ts";
import type { NotReached, Refusal } from "./telegram-api.ts";

// The log's lines of the reader. That reading fails is logged once, at the
// first call of the portal or the first after one that was answered, until a
// call is answered again; this is kept in memory, and starts anew with the
// portal.
export class ReadingLog {
	readonly #logger: Logger;
	#isFailing = false;

	constructor(logger: Logger) {
		this.#logger = logger;
	}

	answered(): void {
		if (this.#isFailing) {
			this.#logger.log("Reading from Telegram works again.");
		}
		this.#isFailing = false;
	}

	failed(failure: NotReached | Refusal): void {
		if (!this.#isFailing) {
			this.#logger.log(readingFailedLine(failure));
		}
		this.#isFailing = true;
	}

	replyNotTaken(updateId: number, failure: NotReached | Refusal): void {
		this.#logger.log(replyNotTakenLine(updateId, failure));
	}
}
