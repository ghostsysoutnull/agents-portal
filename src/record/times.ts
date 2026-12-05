import type { SilenceRule } from "./claim-reading.ts";
import type { RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { projectKeyOf } from "./project-key-of.ts";
import type { RunAsRead } from "./run-reading.ts";
import { Stretches } from "./stretches.ts";
import { UnknownSessionError } from "./unknown-session-error.ts";
import { UnknownWorkItemError } from "./unknown-work-item-error.ts";
import {
	heldStretches,
	readWork,
	stretchesOf,
	type WorkReading,
} from "./work-reading.ts";

// The time inside claims: working, and the rest of it waiting.
type ClaimedTime = {
	readonly workingMs: number;
	readonly waitingMs: number;
};

// Elapsed time is there only once the work item is done.
export type WorkItemTime = ClaimedTime & { readonly elapsedMs?: number };

// Unassigned working time is the session's working time outside its claims.
export type SessionTime = ClaimedTime & {
	readonly unassignedWorkingMs: number;
};

// Works working time and waiting out from the reports and claims in the log.
export class Times {
	readonly #log: EventLog;
	readonly #silence: SilenceRule;

	constructor(log: EventLog, silence: SilenceRule) {
		this.#log = log;
		this.#silence = silence;
	}

	// The time of the sessions that held the work item, inside their claims.
	getOfWorkItem(item: string): WorkItemTime {
		const work = readWork(this.#log, this.#silence, projectKeyOf(item));
		const createdAt = getCreatedAt(work.events, item);
		const finishedAt = findFinishedAt(work.events, item);
		const time = timeOnWorkItem(work, item);
		return finishedAt === undefined
			? time
			: { ...time, elapsedMs: lengthOf(createdAt, finishedAt) };
	}

	getOfSession(project: string, session: number): SessionTime {
		const { runs, claims } = readWork(this.#log, this.#silence, project);
		const sessionRuns = runsOf(runs, session);
		if (sessionRuns.length === 0) {
			throw new UnknownSessionError(project, session);
		}
		const working = workingOf(sessionRuns);
		const inClaims = timeInside(
			stretchesOf(claims.filter((claim) => claim.session === session)),
			working,
		);
		const workingMs = working.lengthMs();
		return {
			workingMs,
			waitingMs: inClaims.waitingMs,
			unassignedWorkingMs: workingMs - inClaims.workingMs,
		};
	}
}

function timeOnWorkItem(
	{ runs, claims }: WorkReading,
	item: string,
): ClaimedTime {
	const holders = new Set(
		claims.filter((claim) => claim.item === item).map(({ session }) => session),
	);
	return [...holders]
		.map((session) =>
			timeInside(
				heldStretches(claims, session, item),
				workingOf(runsOf(runs, session)),
			),
		)
		.reduce(addedUp, { workingMs: 0, waitingMs: 0 });
}

function runsOf(runs: readonly RunAsRead[], session: number): RunAsRead[] {
	return runs.filter((run) => run.session === session);
}

// The time any of a session's runs was working, from its lead on. The main run
// comes first and began with the lead.
function workingOf(sessionRuns: readonly RunAsRead[]): Stretches {
	const working = new Stretches(sessionRuns.flatMap((run) => run.underWay));
	const [main] = sessionRuns;
	return main === undefined ? working : working.startingAt(main.startedAt);
}

function timeInside(claimed: Stretches, working: Stretches): ClaimedTime {
	const workingMs = working.cutTo(claimed).lengthMs();
	return { workingMs, waitingMs: claimed.lengthMs() - workingMs };
}

function addedUp(one: ClaimedTime, other: ClaimedTime): ClaimedTime {
	return {
		workingMs: one.workingMs + other.workingMs,
		waitingMs: one.waitingMs + other.waitingMs,
	};
}

function getCreatedAt(
	events: readonly RecordedEvent[],
	item: string,
): Temporal.Instant {
	const created = events.find(
		(event) => event.kind === "item-created" && event.details.item === item,
	);
	if (created === undefined) {
		throw new UnknownWorkItemError(item);
	}
	return created.at;
}

function findFinishedAt(
	events: readonly RecordedEvent[],
	item: string,
): Temporal.Instant | undefined {
	return events.find(
		(event) => event.kind === "item-finished" && event.details.item === item,
	)?.at;
}

function lengthOf(from: Temporal.Instant, to: Temporal.Instant): number {
	return new Stretches([{ from, to }]).lengthMs();
}
