import type { RecordedEvent } from "./event.ts";
import { compareTimes, isBefore } from "./is-before.ts";
import { subAgentKey } from "./run-reading.ts";
import type { Stretch } from "./stretches.ts";

// A step is 5 seconds of the clock, from a second that divides by 5.
export const STEP_SECONDS = 5;

const NANOSECONDS_PER_SECOND = 1_000_000_000n;
const STEP_NANOSECONDS = BigInt(STEP_SECONDS) * NANOSECONDS_PER_SECOND;

// What a run reported in one step.
export type TimelineStep = {
	readonly at: Temporal.Instant;
	readonly requests: number;
	readonly outputTokens: number;
	readonly tools: readonly string[];
	readonly recordedAt: Temporal.Instant;
};

type StepBeingRead = {
	-readonly [Key in keyof TimelineStep]: TimelineStep[Key];
} & { tools: string[] };

type ReportRead = {
	readonly madeAt: Temporal.Instant;
	readonly subAgentId?: string;
};

type ReportCounted = {
	readonly event: RecordedEvent;
	readonly session: number;
	readonly details: {
		readonly madeAt: string;
		readonly subAgentId?: string;
	};
};

// The steps in which each run of a window reported, read from the events in
// the order they were recorded. A report counts in the step that holds the
// time it was made. The window runs from the step that holds its start to the
// step that holds its end.
export class ReportSteps {
	readonly #firstStep: Temporal.Instant;
	readonly #lastStep: Temporal.Instant;
	readonly #byRun = new Map<string, Map<bigint, StepBeingRead>>();

	constructor(window: Stretch) {
		this.#firstStep = stepStartOf(window.from);
		this.#lastStep = stepStartOf(window.to);
	}

	take(event: RecordedEvent): void {
		if (event.actor.kind !== "session" || isBefore(event.at, this.#firstStep)) {
			return;
		}
		const { session } = event.actor;
		if (event.kind === "model-request-reported") {
			const { outputTokens } = event.details;
			this.#count({ event, session, details: event.details }, (step) => {
				step.requests += 1;
				step.outputTokens += outputTokens;
			});
		} else if (event.kind === "tool-run-reported") {
			const { tool } = event.details;
			this.#count({ event, session, details: event.details }, (step) => {
				if (!step.tools.includes(tool)) {
					step.tools.push(tool);
				}
			});
		}
	}

	// Oldest first.
	of(run: { session: number; subAgentId?: string }): readonly TimelineStep[] {
		return [...(this.#byRun.get(subAgentKey(run))?.values() ?? [])].sort(
			(one, other) => compareTimes(one.at, other.at),
		);
	}

	// Counts the report in its step, which was recorded when the newest of its
	// reports was.
	#count(
		{ event, session, details }: ReportCounted,
		add: (step: StepBeingRead) => void,
	): void {
		const step = this.#stepOf(session, readReport(details), event.at);
		if (step === undefined) {
			return;
		}
		add(step);
		if (isBefore(step.recordedAt, event.at)) {
			step.recordedAt = event.at;
		}
	}

	// The step that holds the time the report was made, made when the run has
	// none there yet. Nothing for a time outside the window.
	#stepOf(
		session: number,
		{ madeAt, subAgentId }: ReportRead,
		recordedAt: Temporal.Instant,
	): StepBeingRead | undefined {
		const at = stepStartOf(madeAt);
		if (isBefore(at, this.#firstStep) || isBefore(this.#lastStep, at)) {
			return undefined;
		}
		const key = subAgentKey({ session, subAgentId });
		const steps = this.#byRun.get(key) ?? new Map<bigint, StepBeingRead>();
		this.#byRun.set(key, steps);
		const step = steps.get(at.epochNanoseconds) ?? {
			at,
			requests: 0,
			outputTokens: 0,
			tools: [],
			recordedAt,
		};
		steps.set(at.epochNanoseconds, step);
		return step;
	}
}

function readReport(details: {
	readonly madeAt: string;
	readonly subAgentId?: string;
}): ReportRead {
	return {
		madeAt: Temporal.Instant.from(details.madeAt),
		...(details.subAgentId === undefined
			? {}
			: { subAgentId: details.subAgentId }),
	};
}

export function stepStartOf(time: Temporal.Instant): Temporal.Instant {
	const nanoseconds = time.epochNanoseconds;
	return Temporal.Instant.fromEpochNanoseconds(
		nanoseconds - (nanoseconds % STEP_NANOSECONDS),
	);
}
