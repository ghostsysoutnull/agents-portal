import { setTimeout as sleep } from "node:timers/promises";
import type { Question } from "../record/questions.ts";

// How long a request for a question is held, and how often the question is
// read meanwhile.
export type QuestionWait = {
	readonly hold: Temporal.Duration;
	readonly second: Temporal.Duration;
};

const ONE_SECOND = Temporal.Duration.from({ seconds: 1 });
// The hold is two thirds of the silence limit.
const THIRDS_OF_THE_LIMIT_HELD = 2;
const THIRDS_IN_THE_LIMIT = 3;

// The hold ends well before the session that waits is found dead, so that the
// next request comes in time to keep it alive.
export function questionWaitFor(silenceLimit: Temporal.Duration): QuestionWait {
	const holdMs = Math.round(
		(silenceLimit.total("milliseconds") * THIRDS_OF_THE_LIMIT_HELD) /
			THIRDS_IN_THE_LIMIT,
	);
	return {
		hold: Temporal.Duration.from({ milliseconds: holdMs }),
		second: ONE_SECOND,
	};
}

// A request held for a question that was open when it came.
export type HeldRequest = {
	readonly question: Question;
	readonly readAgain: () => Question;
	// Aborted when the caller hangs up.
	readonly hangUp: AbortSignal;
};

// Holds a request until its question is no longer open, the hold ends or the
// caller hangs up, reading the question once a second. The second and the
// hold run on the process's own timers, not on the portal's clock, which a
// test stops.
export class QuestionHold {
	readonly #holdMs: number;
	readonly #secondMs: number;

	constructor({ hold, second }: QuestionWait) {
		this.#holdMs = hold.total("milliseconds");
		this.#secondMs = second.total("milliseconds");
	}

	// The question as last read: nothing is read once the hold has ended. The
	// hold's timer is cleared when the hold ends early, so none is left
	// running.
	async whileOpen(request: HeldRequest): Promise<Question> {
		const holdEnded = new AbortController();
		const holdTimer = setTimeout(() => holdEnded.abort(), this.#holdMs);
		try {
			return await this.#readWhileOpen(
				request,
				AbortSignal.any([request.hangUp, holdEnded.signal]),
			);
		} finally {
			clearTimeout(holdTimer);
		}
	}

	async #readWhileOpen(
		{ question, readAgain }: HeldRequest,
		ended: AbortSignal,
	): Promise<Question> {
		let lastRead = question;
		while (lastRead.state === "open" && (await this.#secondPassed(ended))) {
			lastRead = readAgain();
		}
		return lastRead;
	}

	async #secondPassed(ended: AbortSignal): Promise<boolean> {
		try {
			await sleep(this.#secondMs, undefined, { signal: ended });
			return true;
		} catch (error) {
			if (ended.aborted) {
				return false;
			}
			throw error;
		}
	}
}
