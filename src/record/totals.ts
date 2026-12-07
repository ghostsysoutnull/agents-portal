import { sum } from "../sum.ts";
import { type AgentRow, agentRowsOf } from "./agent-rows.ts";
import { type DefectRow, defectRowsOf } from "./defect-rows.ts";
import type { RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { type FaultsByItemRow, faultsByItemOf } from "./faults-by-item.ts";
import {
	type FindingAndModels,
	findingsAndModelsOnItem,
} from "./finding-models.ts";
import {
	type FaultsByRow,
	type FinderRow,
	faultsIn,
	findingTotalsOf,
} from "./finding-totals.ts";
import { isBefore } from "./is-before.ts";
import { readingsOfItemsWithFindings } from "./item-readings.ts";
import type { ProjectReadings } from "./project-readings.ts";
import { projectReworkOf } from "./project-rework.ts";
import type { Projects } from "./projects.ts";
import { reworkRunsOf, type WorkItemRework } from "./rework.ts";
import { measuredIn, type Overhead, overheadOf } from "./tool-calls.ts";
import { UsageOnItems } from "./usage-on-items.ts";
import { totalsByModelAndEffort, type UsageTotal } from "./usage-totals.ts";
import { type Week, weeksOf } from "./weeks.ts";
import { rowsOf, type WorkItemRow } from "./work-item-rows.ts";
import { WorkItemTimes } from "./work-item-times.ts";
import { type WorkItem, workItemsIn } from "./work-items.ts";
import {
	type PeriodReading,
	periodOf,
	type WorkReading,
} from "./work-reading.ts";
import { type SessionTime, WorkTimes } from "./work-times.ts";

const HOURS_PER_DAY = 24;

// The working time of every session added up, cut to the period.
export type TotalTime = SessionTime & { readonly defectWorkingMs: number };

// A period ends at the time of the answer. It has no start when it covers
// everything.
type Period = {
	readonly from?: Temporal.Instant;
	readonly to: Temporal.Instant;
};

// Each headline figure falls in the period by its own time. The rows cover
// the work items done in the period, with all they cost whenever it was spent.
export type ProjectTotals = Period & {
	readonly usage: readonly UsageTotal[];
	readonly unassigned: readonly UsageTotal[];
	readonly time: TotalTime;
	readonly itemsDone: number;
	readonly defectsFound: number;
	readonly defectsWorkedOn: number;
	readonly overhead: Overhead;
	readonly faultsCaught: number;
	readonly findingsRejected: number;
	readonly rework: WorkItemRework;
	readonly rows: readonly WorkItemRow[];
	readonly agents: readonly AgentRow[];
	readonly defects: readonly DefectRow[];
	readonly faultsBy: readonly FaultsByRow[];
	readonly finders: readonly FinderRow[];
	readonly faultsByItem: readonly FaultsByItemRow[];
	readonly weeks: readonly Week[];
};

type Headline = Omit<
	ProjectTotals,
	| "from"
	| "to"
	| "rows"
	| "agents"
	| "defects"
	| "overhead"
	| "faultsCaught"
	| "findingsRejected"
	| "rework"
	| "faultsBy"
	| "finders"
	| "faultsByItem"
	| "weeks"
>;

// Works a project's cost, time and defects out from its log, read once and up
// to one time.
export class Totals {
	readonly #log: EventLog;
	readonly #projects: Projects;
	readonly #readings: ProjectReadings;

	constructor(log: EventLog, projects: Projects, readings: ProjectReadings) {
		this.#log = log;
		this.#projects = projects;
		this.#readings = readings;
	}

	// For everything, or for the period that starts at the moment from.
	getOf(project: string, from?: Temporal.Instant): ProjectTotals {
		const to = this.#log.now();
		return this.#getOfPeriod(project, {
			to,
			...(from === undefined ? {} : { from }),
		});
	}

	// For that many times 24 hours back from now.
	getOfLastDays(project: string, days: number): ProjectTotals {
		const to = this.#log.now();
		const from = to.subtract({ hours: days * HOURS_PER_DAY });
		return this.#getOfPeriod(project, { to, from });
	}

	#getOfPeriod(project: string, period: Period): ProjectTotals {
		this.#projects.get(project);
		const events = this.#log.getEvents(project);
		const work = this.#readings.readWorkUpTo(project, period.to);
		const workItems = this.#readings.getWorkItems(project);
		const inPeriod = periodOf(work, period.from);
		const done = new Set(finishedIn(inPeriod.events));
		const defectsFound = defectsFoundIn(
			period.from === undefined ? workItems : workItemsIn(inPeriod.events),
		);
		const workTimes = new WorkTimes(work);
		const periodTimes =
			period.from === undefined ? workTimes : new WorkTimes(inPeriod);
		const items = {
			workItems,
			times: new WorkItemTimes(work, workItems, workTimes),
			usage: new UsageOnItems(work.runs),
		};
		const readings = readingsOfItemsWithFindings(work);
		const findingsByItem = findingsOfItems(readings);
		const findingsRecorded = findingsRecordedIn(findingsByItem, period.from);
		const findingTotals = findingTotalsOf(findingsRecorded);
		return {
			...period,
			...headlineOf(inPeriod, periodTimes, {
				workItems,
				foundCount: defectsFound.length,
			}),
			overhead: overheadOf(measuredIn(inPeriod.events), inPeriod.usage),
			faultsCaught: findingTotals.faultsCaught,
			findingsRejected: findingTotals.findingsRejected,
			rework: reworkIn(readings, period.from),
			rows: rowsOf(items, done),
			agents: agentRowsOf(work, period.from),
			defects: defectRowsOf(items, defectsFound),
			faultsBy: findingTotals.faultsBy,
			finders: findingTotals.finders,
			faultsByItem: faultsByItemOf({
				findingsByItem,
				workItems,
				events,
				...(period.from === undefined ? {} : { from: period.from }),
			}),
			weeks: weeksOf({
				project,
				work,
				periodReading: inPeriod,
				...period,
				timeZone: this.#log.timeZone(),
				defectsFound,
				faults: faultsIn(findingsRecorded),
			}),
		};
	}
}

// The defects of the answer: all the project's work items, whenever they were
// created, and how many defects were found in the period.
type DefectsReading = {
	readonly workItems: readonly WorkItem[];
	readonly foundCount: number;
};

function headlineOf(
	period: PeriodReading,
	times: WorkTimes,
	{ workItems, foundCount }: DefectsReading,
): Headline {
	const { usage } = period;
	const defectWorkingTimes = defectsIn(workItems).map(
		(defect) => times.getOnWorkItem(defect.id).workingMs,
	);
	return {
		usage: totalsByModelAndEffort(usage),
		unassigned: totalsByModelAndEffort(
			usage.filter((entry) => entry.item === undefined),
		),
		time: {
			...times.getOfAllSessions(),
			defectWorkingMs: sum(defectWorkingTimes),
		},
		itemsDone: finishedIn(period.events).length,
		defectsFound: foundCount,
		defectsWorkedOn: defectWorkingTimes.filter((ms) => ms > 0).length,
	};
}

// The findings of each work item, numbered as the whole record has them.
function findingsOfItems(
	readings: ReadonlyMap<string, WorkReading>,
): Map<string, FindingAndModels[]> {
	return new Map(
		[...readings].map(([item, reading]) => [
			item,
			findingsAndModelsOnItem(reading.events, reading.runs, item),
		]),
	);
}

function findingsRecordedIn(
	findingsByItem: ReadonlyMap<string, readonly FindingAndModels[]>,
	from?: Temporal.Instant,
): FindingAndModels[] {
	return [...findingsByItem.values()]
		.flat()
		.filter(({ finding }) => from === undefined || !isBefore(finding.at, from));
}

function reworkIn(
	readings: ReadonlyMap<string, WorkReading>,
	from?: Temporal.Instant,
): WorkItemRework {
	const reworks = [...readings].map(([item, reading]) =>
		reworkRunsOf(reading, item),
	);
	return projectReworkOf(reworks, from);
}

function defectsIn(workItems: readonly WorkItem[]): WorkItem[] {
	return workItems.filter((workItem) => workItem.kind === "defect");
}

// The defects filed in the period that are not archived, given the work items
// as the period's events tell them. Whatever happened to one after it was
// filed is in the period too, which ends now.
function defectsFoundIn(workItems: readonly WorkItem[]): WorkItem[] {
	return defectsIn(workItems).filter((defect) => defect.status !== "archived");
}

// The work items marked done when the events were recorded. A work item does
// not keep when it was done.
function finishedIn(events: readonly RecordedEvent[]): string[] {
	return events.flatMap((event) =>
		event.kind === "item-finished" ? [event.details.item] : [],
	);
}
