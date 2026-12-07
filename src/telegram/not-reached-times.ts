import type { Clock } from "../record/clock.ts";
import type { CallEnding, Refusal } from "./telegram-api.ts";

// Telegram's refusal for too many messages: the message is tried again.
const TOO_MANY_REQUESTS = 429;

// For each project, the time since when its tries to send do not reach
// Telegram. It is kept in memory alone, and starts anew with the portal.
export class NotReachedTimes {
	readonly #clock: Clock;
	readonly #sinceOfProject = new Map<string, Temporal.Instant>();

	constructor(clock: Clock) {
		this.#clock = clock;
	}

	// A try not reached sets the time at its end, unless one is set already.
	// A try reached takes it away.
	noteTry(project: string, ending: CallEnding<unknown>): void {
		if (isReached(ending)) {
			this.#sinceOfProject.delete(project);
		} else if (!this.#sinceOfProject.has(project)) {
			this.#sinceOfProject.set(project, this.#clock.now());
		}
	}

	forget(project: string): void {
		this.#sinceOfProject.delete(project);
	}

	// Undefined while the project's last try was reached, or there was none.
	find(project: string): Temporal.Instant | undefined {
		return this.#sinceOfProject.get(project);
	}
}

// Answered or refused. Refused for too many messages is as not reached.
export function isReached(ending: CallEnding<unknown>): boolean {
	return (
		ending.kind === "answered" ||
		(ending.kind === "refused" && ending.errorCode !== TOO_MANY_REQUESTS)
	);
}

// A refusal other than for too many messages: Telegram was reached, and the
// call is not tried again. Undefined for any other ending.
export function findFinalRefusal(
	ending: CallEnding<unknown>,
): Refusal | undefined {
	return ending.kind === "refused" && isReached(ending) ? ending : undefined;
}
