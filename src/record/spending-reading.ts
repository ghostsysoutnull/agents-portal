import type { RecordedEvent } from "./event.ts";
import { compareTimes, isBefore } from "./is-before.ts";
import { STEP_SECONDS, stepStartOf } from "./report-steps.ts";
import type { Stretch } from "./stretches.ts";

// A figure counts the model requests of the seconds before its moment.
export const SPENDING_SECONDS = 60;

// What the model requests of one stretch of 60 seconds came to.
export type Spending = {
	readonly costUsd: number;
	readonly outputTokens: number;
	readonly requests: number;
};

export type SpendingMoment = Spending & { readonly at: Temporal.Instant };

export type ProjectSpending = {
	readonly now: Spending;
	readonly trace: readonly SpendingMoment[];
};

type RequestMade = {
	readonly session: number;
	readonly madeAt: Temporal.Instant;
	readonly costUsd: number;
	readonly outputTokens: number;
};

// The project's and each session's spending, read from the events in the
// order they were recorded. A request counts at the time it was made. Only the
// requests recorded from 60 seconds before the window's first step are kept,
// so that the first moment of the trace has its whole 60 seconds.
export class SpendingReading {
	readonly #firstStep: Temporal.Instant;
	readonly #lastStep: Temporal.Instant;
	readonly #asOf: Temporal.Instant;
	readonly #keptFrom: Temporal.Instant;
	readonly #requests: RequestMade[] = [];
	readonly #sessionsWithRequests = new Set<number>();

	constructor(window: Stretch) {
		this.#firstStep = stepStartOf(window.from);
		this.#lastStep = stepStartOf(window.to);
		this.#asOf = window.to;
		this.#keptFrom = this.#firstStep.subtract({ seconds: SPENDING_SECONDS });
	}

	take(event: RecordedEvent): void {
		if (
			event.actor.kind !== "session" ||
			event.kind !== "model-request-reported"
		) {
			return;
		}
		const { session } = event.actor;
		this.#sessionsWithRequests.add(session);
		if (isBefore(event.at, this.#keptFrom)) {
			return;
		}
		const { madeAt, costUsd, outputTokens } = event.details;
		this.#requests.push({
			session,
			madeAt: Temporal.Instant.from(madeAt),
			costUsd,
			outputTokens,
		});
	}

	getProject(): ProjectSpending {
		return {
			now: this.#figureAt(this.#asOf, this.#requests),
			trace: this.#traceOf(this.#requestsByTimeMade()),
		};
	}

	// Nothing for a session that has made no model request at all.
	findSession(session: number): Spending | undefined {
		if (!this.#sessionsWithRequests.has(session)) {
			return undefined;
		}
		return this.#figureAt(
			this.#asOf,
			this.#requests.filter((request) => request.session === session),
		);
	}

	#moments(): Temporal.Instant[] {
		const moments: Temporal.Instant[] = [];
		for (
			let at = this.#firstStep;
			!isBefore(this.#lastStep, at);
			at = at.add({ seconds: STEP_SECONDS })
		) {
			moments.push(at);
		}
		return moments;
	}

	#requestsByTimeMade(): RequestMade[] {
		return [...this.#requests].sort((one, other) =>
			compareTimes(one.madeAt, other.madeAt),
		);
	}

	// Walks the requests and the moments together, oldest first, so that a
	// moment adds up only the requests of its own 60 seconds. Each moment adds
	// them afresh, so that no float drifts from taking one away.
	#traceOf(byTimeMade: readonly RequestMade[]): SpendingMoment[] {
		const trace: SpendingMoment[] = [];
		let first = 0;
		let end = 0;
		for (const at of this.#moments()) {
			const since = at.subtract({ seconds: SPENDING_SECONDS });
			while (wasMadeBefore(byTimeMade[end], at)) {
				end += 1;
			}
			while (first < end && wasMadeBefore(byTimeMade[first], since)) {
				first += 1;
			}
			if (first < end) {
				trace.push({ at, ...sumOf(byTimeMade.slice(first, end)) });
			}
		}
		return trace;
	}

	// The requests made at the moment less 60 seconds or after it, and before it.
	#figureAt(
		moment: Temporal.Instant,
		requests: readonly RequestMade[],
	): Spending {
		const since = moment.subtract({ seconds: SPENDING_SECONDS });
		return sumOf(
			requests.filter(
				({ madeAt }) => !isBefore(madeAt, since) && isBefore(madeAt, moment),
			),
		);
	}
}

function sumOf(requests: readonly RequestMade[]): Spending {
	return {
		costUsd: requests.reduce((sum, { costUsd }) => sum + costUsd, 0),
		outputTokens: requests.reduce(
			(sum, { outputTokens }) => sum + outputTokens,
			0,
		),
		requests: requests.length,
	};
}

// False past the last request.
function wasMadeBefore(
	request: RequestMade | undefined,
	time: Temporal.Instant,
): boolean {
	return request !== undefined && isBefore(request.madeAt, time);
}
