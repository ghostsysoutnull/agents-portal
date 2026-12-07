import { isReached, type NotReachedTimes } from "./not-reached-times.ts";
import type { SendingLog } from "./sending-log.ts";
import type { CallEnding } from "./telegram-api.ts";

// Notes how each try of a pass to reach Telegram for a project ended: in the
// time since when the project is not reached, and in the log's lines that
// say it is not reached, or reached again.
export class TelegramTries {
	readonly #notReached: NotReachedTimes;
	readonly #log: SendingLog;

	constructor(notReached: NotReachedTimes, log: SendingLog) {
		this.#notReached = notReached;
		this.#log = log;
	}

	// An answered call is always reached: its kind is looked at for the type.
	note(project: string, ending: CallEnding<unknown>): void {
		this.#notReached.noteTry(project, ending);
		if (ending.kind !== "answered" && !isReached(ending)) {
			this.#log.notReached(project, ending);
			return;
		}
		this.#log.reached(project);
	}
}
