import type { SilenceRule } from "./claim-reading.ts";
import type { RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { isBefore } from "./is-before.ts";
import { projectKeyOf } from "./project-key-of.ts";
import { Stretches } from "./stretches.ts";
import { sum } from "./sum.ts";
import { UnknownSessionError } from "./unknown-session-error.ts";
import { UnknownWorkItemError } from "./unknown-work-item-error.ts";
import { findCauseIn } from "./work-items.ts";
import {
	heldStretches,
	type RunWork,
	readWork,
	stretchesOf,
	type WorkAndClaims,
	type WorkReading,
} from "./work-reading.ts";

// The time inside claims: working, and the rest of it waiting.
type ClaimedTime = {
	readonly workingMs: number;
	readonly waitingMs: number;
};

// Elapsed time is there only once the work item is done. A defect has lived
// from when its cause was marked done to when it was created, so only one
// whose cause was done by then has a life.
export type WorkItemTime = ClaimedTime & {
	readonly elapsedMs?: number;
	readonly livedMs?: number;
};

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
		return workItemTimeOf(work, item);
	}

	getOfSession(project: string, session: number): SessionTime {
		const work = readWork(this.#log, this.#silence, project);
		if (runsOf(work.runs, session).length === 0) {
			throw new UnknownSessionError(project, session);
		}
		return sessionTimeOf(work, session);
	}
}

export function workItemTimeOf(work: WorkReading, item: string): WorkItemTime {
	return workItemTimeFrom(work, item, getCreatedAt(work.events, item));
}

// For a caller that has when the work item was created already.
export function workItemTimeFrom(
	work: WorkReading,
	item: string,
	createdAt: Temporal.Instant,
): WorkItemTime {
	const { events } = work;
	const finishedAt = findFinishedAt(events, item);
	const livedMs = findLivedMs(events, item, createdAt);
	return {
		...timeOnWorkItem(work, item),
		...(finishedAt === undefined
			? {}
			: { elapsedMs: lengthOf(createdAt, finishedAt) }),
		...(livedMs === undefined ? {} : { livedMs }),
	};
}

function findLivedMs(
	events: readonly RecordedEvent[],
	defect: string,
	createdAt: Temporal.Instant,
): number | undefined {
	const cause = findCauseIn(events, defect);
	const causeDoneAt =
		cause === undefined ? undefined : findFinishedAt(events, cause);
	return causeDoneAt !== undefined && !isBefore(createdAt, causeDoneAt)
		? lengthOf(causeDoneAt, createdAt)
		: undefined;
}

// The time of every session that has a run, added up.
export function sessionTimesOf(work: WorkAndClaims): SessionTime {
	const sessions = new Set(work.runs.map(({ session }) => session));
	const times = [...sessions].map((session) => sessionTimeOf(work, session));
	return {
		workingMs: sum(times.map((time) => time.workingMs)),
		waitingMs: sum(times.map((time) => time.waitingMs)),
		unassignedWorkingMs: sum(times.map((time) => time.unassignedWorkingMs)),
	};
}

export function sessionTimeOf(
	{ runs, claims }: WorkAndClaims,
	session: number,
): SessionTime {
	const working = workingOf(runsOf(runs, session));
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

// The time of the sessions that held the work item, inside their claims.
export function timeOnWorkItem(
	{ runs, claims }: WorkAndClaims,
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

function runsOf(runs: readonly RunWork[], session: number): RunWork[] {
	return runs.filter((run) => run.session === session);
}

// The time any of a session's runs was working, from its lead on. The main run
// comes first and began with the lead.
function workingOf(sessionRuns: readonly RunWork[]): Stretches {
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

export function getCreatedAt(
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
