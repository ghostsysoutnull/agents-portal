import type { SilenceRule } from "./claim-reading.ts";
import type { EventLog } from "./event-log.ts";
import { findingsIn } from "./findings.ts";
import { isBefore } from "./is-before.ts";
import { projectKeyOf } from "./project-key-of.ts";
import type { UsageEntry } from "./runs.ts";
import { Stretches } from "./stretches.ts";
import { totalsByModelAndEffort, type UsageTotal } from "./usage-totals.ts";
import { heldStretches, readWork, type WorkReading } from "./work-reading.ts";

// What the sub-agents that were sent back spent on a work item after a fault
// was recorded: a floor of the fixing its faults caused.
export type WorkItemRework = {
	readonly usage: readonly UsageTotal[];
	readonly workingMs: number;
};

// A run's usage on a work item, and its working time inside its session's
// claims on it.
export type WorkOnItem = {
	readonly usage: readonly UsageEntry[];
	readonly working: Stretches;
};

// Works a work item's rework out from the reports, claims and findings in the
// log, read once.
export class Rework {
	readonly #log: EventLog;
	readonly #silence: SilenceRule;

	constructor(log: EventLog, silence: SilenceRule) {
		this.#log = log;
		this.#silence = silence;
	}

	getOfWorkItem(item: string): WorkItemRework {
		const work = readWork(this.#log, this.#silence, projectKeyOf(item));
		return workItemReworkOf(work, item);
	}
}

// The usage is totalled in the order its requests were made. A moment in
// which two runs reworked is counted once.
export function workItemReworkOf(
	work: WorkReading,
	item: string,
): WorkItemRework {
	const reworks = reworkRunsOf(work, item);
	return {
		usage: totalsByModelAndEffort(
			reworks.flatMap((rework) => rework.usage).sort(byTimeMade),
		),
		workingMs: workingOf(reworks).lengthMs(),
	};
}

// What each sub-agent run that was sent back spent and worked on the work
// item from its fault on, before any period cuts it.
export function reworkRunsOf(work: WorkReading, item: string): WorkOnItem[] {
	const faultTimes = faultTimesOf(work, item);
	return subAgentWorkOn(work, item).flatMap((run) => reworkOf(run, faultTimes));
}

// A moment in which two runs reworked is counted once.
export function workingOf(reworks: readonly WorkOnItem[]): Stretches {
	return reworks.reduce(
		(working, rework) => working.joinedWith(rework.working),
		new Stretches([]),
	);
}

// Oldest first. A rejected or withdrawn finding is no fault.
function faultTimesOf(
	{ events }: WorkReading,
	item: string,
): Temporal.Instant[] {
	return findingsIn(events, item)
		.filter((finding) => finding.rejected !== true)
		.map((finding) => finding.at);
}

// A main run has no rework, so only the sub-agents' runs are read.
function subAgentWorkOn(
	{ runs, claims }: WorkReading,
	item: string,
): WorkOnItem[] {
	return runs
		.filter((run) => run.subAgentId !== undefined)
		.map((run) => ({
			usage: run.usage.filter((entry) => entry.item === item),
			working: new Stretches(run.underWay).cutTo(
				heldStretches(claims, run.session, item),
			),
		}));
}

// None for a run with no fault recorded after its first request on the work
// item. A request made at the very time of the fault is rework.
function reworkOf(
	run: WorkOnItem,
	faultTimes: readonly Temporal.Instant[],
): WorkOnItem[] {
	const start = findReworkStart(run.usage, faultTimes);
	if (start === undefined) {
		return [];
	}
	return [
		{
			usage: run.usage.filter((entry) => !isBefore(entry.madeAt, start)),
			working: run.working.startingAt(start),
		},
	];
}

// The first fault recorded after the run's first request on the work item.
// A run whose first request was made at the very time of a fault began after
// it.
function findReworkStart(
	usage: readonly UsageEntry[],
	faultTimes: readonly Temporal.Instant[],
): Temporal.Instant | undefined {
	const [firstRequest] = [...usage].sort(byTimeMade);
	if (firstRequest === undefined) {
		return undefined;
	}
	return faultTimes.find((time) => isBefore(firstRequest.madeAt, time));
}

export function byTimeMade(one: UsageEntry, other: UsageEntry): number {
	return Temporal.Instant.compare(one.madeAt, other.madeAt);
}
