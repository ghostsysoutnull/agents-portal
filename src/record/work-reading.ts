import {
	type EndedClaim,
	readClaims,
	type SilenceRule,
} from "./claim-reading.ts";
import type { RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { isBefore } from "./is-before.ts";
import { type RunAsRead, RunReading } from "./run-reading.ts";
import type { UsageEntry } from "./runs.ts";
import { type Stretch, Stretches } from "./stretches.ts";

// What a project's log shows of the work in it, read once, up to a time.
export type WorkReading = {
	readonly events: readonly RecordedEvent[];
	readonly runs: readonly RunAsRead[];
	readonly claims: readonly EndedClaim[];
};

// The work under way of each run, and every claim; one still held is counted
// up to the time of the reading. What the rules of time need.
export type WorkAndClaims = {
	readonly runs: readonly RunWork[];
	readonly claims: readonly EndedClaim[];
};

// A run's own model requests and tool runs under way, from when it started.
export type RunWork = Pick<RunAsRead, "session" | "startedAt" | "underWay">;

// A period's events, usage, work and claims, cut to the period. Its runs keep
// only their work, so that nothing of the whole log passes for the period's.
export type PeriodReading = WorkAndClaims & {
	readonly events: readonly RecordedEvent[];
	readonly usage: readonly UsageEntry[];
};

export function readWork(
	log: EventLog,
	silence: SilenceRule,
	project: string,
): WorkReading {
	return readWorkUpTo(log.getEvents(project), silence, log.now());
}

// A report may arrive after the claim it was made in has ended, so the claims
// are read to the end before any usage is given its work item. A claim still
// held is counted up to the time.
export function readWorkUpTo(
	events: readonly RecordedEvent[],
	silence: SilenceRule,
	time: Temporal.Instant,
): WorkReading {
	const claims = readClaims(events, silence, time);
	const runReading = new RunReading([
		...claims.getEnded(),
		...claims.getHeld(),
	]);
	for (const event of events) {
		runReading.apply(event);
	}
	return {
		events,
		runs: runReading.getRuns(),
		claims: claims.getAllUpTo(time),
	};
}

// The figures of a period: from its start on, that moment included, or
// everything when it has no start. Only what was recorded, made, under way or
// claimed in the period is in it.
export function periodOf(
	work: WorkReading,
	from?: Temporal.Instant,
): PeriodReading {
	const { events, runs, claims } = work;
	if (from === undefined) {
		return { events, usage: runs.flatMap((run) => run.usage), runs, claims };
	}
	return {
		events: events.filter((event) => !isBefore(event.at, from)),
		usage: runs
			.flatMap((run) => run.usage)
			.filter((entry) => !isBefore(entry.madeAt, from)),
		runs: runs.map((run) => runWorkSince(run, from)),
		claims: claims.flatMap((claim) => claimSince(claim, from)),
	};
}

function runWorkSince(run: RunWork, moment: Temporal.Instant): RunWork {
	return {
		session: run.session,
		startedAt: run.startedAt,
		underWay: stretchesSince(run.underWay, moment),
	};
}

function claimSince(claim: EndedClaim, moment: Temporal.Instant): EndedClaim[] {
	return stretchSince({ from: claim.beganAt, to: claim.endedAt }, moment).map(
		({ from }) => ({ ...claim, beganAt: from }),
	);
}

// From the moment on, or all of them when there is no moment.
export function stretchesSince(
	stretches: readonly Stretch[],
	moment?: Temporal.Instant,
): Stretch[] {
	return moment === undefined
		? [...stretches]
		: stretches.flatMap((stretch) => stretchSince(stretch, moment));
}

// None when the stretch ended before the moment.
function stretchSince(stretch: Stretch, moment: Temporal.Instant): Stretch[] {
	if (!isBefore(moment, stretch.to)) {
		return [];
	}
	return [
		{
			from: isBefore(stretch.from, moment) ? moment : stretch.from,
			to: stretch.to,
		},
	];
}

// The time a session held a work item.
export function heldStretches(
	claims: readonly EndedClaim[],
	session: number,
	item: string,
): Stretches {
	return stretchesOf(
		claims.filter((claim) => claim.session === session && claim.item === item),
	);
}

export function stretchesOf(claims: readonly EndedClaim[]): Stretches {
	return new Stretches(
		claims.map(({ beganAt, endedAt }) => ({ from: beganAt, to: endedAt })),
	);
}
