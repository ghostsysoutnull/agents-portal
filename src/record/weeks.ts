import type { EndedClaim } from "./claim-reading.ts";
import type { RecordedEvent } from "./event.ts";
import type { FindingAndModels } from "./finding-models.ts";
import { isBefore } from "./is-before.ts";
import type { UsageEntry } from "./runs.ts";
import type { Stretch } from "./stretches.ts";
import { UnknownProjectError } from "./unknown-project-error.ts";
import { type Spend, spendOf } from "./usage-totals.ts";
import { WeekStarts } from "./week-starts.ts";
import { WeekTable } from "./week-table.ts";
import type { WorkItem } from "./work-items.ts";
import type { PeriodReading, RunWork, WorkReading } from "./work-reading.ts";
import { WorkTimes } from "./work-times.ts";

// The figures of one week, from the first moment of its Monday.
export type Week = Spend & {
	readonly startsAt: Temporal.Instant;
	readonly workingMs: number;
	readonly waitingMs: number;
	readonly defectsFound: number;
	readonly faultsCaught: number;
};

// What the weeks are worked out from: the whole reading of the project, the
// reading of the period cut from it, the end of the period and its start if it
// has one, and the defects and the faults the headline counts.
export type WeeksReading = {
	readonly project: string;
	readonly work: WorkReading;
	readonly periodReading: PeriodReading;
	readonly from?: Temporal.Instant;
	readonly to: Temporal.Instant;
	readonly timeZone: string;
	readonly defectsFound: readonly WorkItem[];
	readonly faults: readonly FindingAndModels[];
};

// What falls in one week. Each run has its work under way in the week, and the
// main run of each session is there even with none: the working time of a
// session is cut at the lead, the start of its main run.
type WeekContents = {
	readonly usage: UsageEntry[];
	readonly runs: Map<RunWork, Stretch[]>;
	readonly claims: EndedClaim[];
	defectsFound: number;
	faultsCaught: number;
};

// One entry for each week from the one that holds the start of the reading to
// the one that holds the end of the period. The last holds what is dated
// after the end, so that the weeks add up to the period.
export function weeksOf(reading: WeeksReading): Week[] {
	const starts = new WeekStarts(
		startOfReadingOf(reading),
		reading.to,
		reading.timeZone,
	);
	const table = new WeekTable(starts, emptyContents);
	placeUsage(table, reading.periodReading);
	placeDefects(table, reading);
	placeFaults(table, reading.faults);
	placeWork(table, reading.periodReading);
	return table.map(weekOf);
}

function emptyContents(): WeekContents {
	return {
		usage: [],
		runs: new Map(),
		claims: [],
		defectsFound: 0,
		faultsCaught: 0,
	};
}

// The project's creation, or the start of the period when that is later.
function startOfReadingOf({
	project,
	work,
	from,
}: WeeksReading): Temporal.Instant {
	const createdAt = createdAtIn(project, work.events);
	return from !== undefined && isBefore(createdAt, from) ? from : createdAt;
}

function createdAtIn(
	project: string,
	events: readonly RecordedEvent[],
): Temporal.Instant {
	const created = events.find((event) => event.kind === "project-created");
	if (created === undefined) {
		throw new UnknownProjectError(project);
	}
	return created.at;
}

function placeUsage(
	table: WeekTable<WeekContents>,
	{ usage }: PeriodReading,
): void {
	for (const entry of usage) {
		table.at(entry.madeAt).usage.push(entry);
	}
}

function placeDefects(
	table: WeekTable<WeekContents>,
	{ periodReading, defectsFound }: WeeksReading,
): void {
	const ids = new Set(defectsFound.map(({ id }) => id));
	for (const event of periodReading.events) {
		if (event.kind === "item-created" && ids.has(event.details.item)) {
			table.at(event.at).defectsFound++;
		}
	}
}

function placeFaults(
	table: WeekTable<WeekContents>,
	faults: readonly FindingAndModels[],
): void {
	for (const { finding } of faults) {
		table.at(finding.at).faultsCaught++;
	}
}

// A stretch that runs over a start of a week is cut there.
function placeWork(
	table: WeekTable<WeekContents>,
	{ runs, claims }: PeriodReading,
): void {
	for (const main of mainRunsOf(runs)) {
		table.each((contents) => contents.runs.set(main, []));
	}
	for (const run of runs) {
		for (const stretch of run.underWay) {
			for (const piece of table.cut(stretch)) {
				underWayOf(piece.entry, run).push(piece.stretch);
			}
		}
	}
	for (const claim of claims) {
		for (const piece of table.cut(claimedStretch(claim))) {
			piece.entry.claims.push({
				...claim,
				beganAt: piece.stretch.from,
				endedAt: piece.stretch.to,
			});
		}
	}
}

// The first run of each session is its main run.
function mainRunsOf(runs: readonly RunWork[]): RunWork[] {
	const mains = new Map<number, RunWork>();
	for (const run of runs) {
		if (!mains.has(run.session)) {
			mains.set(run.session, run);
		}
	}
	return [...mains.values()];
}

function underWayOf({ runs }: WeekContents, run: RunWork): Stretch[] {
	const existing = runs.get(run);
	if (existing !== undefined) {
		return existing;
	}
	const created: Stretch[] = [];
	runs.set(run, created);
	return created;
}

function claimedStretch({ beganAt, endedAt }: EndedClaim): Stretch {
	return { from: beganAt, to: endedAt };
}

function weekOf(contents: WeekContents, startsAt: Temporal.Instant): Week {
	const { workingMs, waitingMs } = new WorkTimes({
		runs: [...contents.runs].map(([run, underWay]) => ({ ...run, underWay })),
		claims: contents.claims,
	}).getOfAllSessions();
	return {
		startsAt,
		...spendOf(contents.usage),
		workingMs,
		waitingMs,
		defectsFound: contents.defectsFound,
		faultsCaught: contents.faultsCaught,
	};
}
