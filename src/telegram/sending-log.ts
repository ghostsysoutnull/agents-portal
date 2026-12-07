import { type Logger, messageOf } from "../logging/logger.ts";
import {
	changeRefusedLine,
	notReachedLine,
	type ProjectQuestion,
	questionRefusedLine,
	refusedLine,
} from "./call-failure-lines.ts";
import type { NotReached, Refusal } from "./telegram-api.ts";

// The log's lines of what became of the messages for what happens and of
// the questions. That a
// project does not reach Telegram is logged once, with the first try's reason,
// until it is reached again; this is kept in memory, and starts anew with the
// portal. No line holds the bot's key or the address of a call.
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

	notReached(project: string, failure: NotReached | Refusal): void {
		if (!this.#notReached.has(project)) {
			this.#logger.log(notReachedLine(project, failure));
		}
		this.#notReached.add(project);
	}

	refused(project: string, refusal: Refusal): void {
		this.#logger.log(refusedLine(project, refusal));
	}

	questionRefused(question: ProjectQuestion, refusal: Refusal): void {
		this.#logger.log(questionRefusedLine(question, refusal));
	}

	changeRefused(question: ProjectQuestion, refusal: Refusal): void {
		this.#logger.log(changeRefusedLine(question, refusal));
	}

	passFailed(project: string, error: unknown): void {
		this.#logger.log(
			`The pass for Telegram failed for ${project}: ${messageOf(error)}`,
		);
	}
}
