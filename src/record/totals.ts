import { type AgentRow, agentRowsOf } from "./agent-rows.ts";
import type { SilenceRule } from "./claim-reading.ts";
import { type DefectRow, defectRowsOf } from "./defect-rows.ts";
import type { RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import {
	type FindingAndModels,
	findingsAndModelsOnItem,
} from "./finding-models.ts";
import {
	type FaultsByRow,
	type FinderRow,
	findingTotalsOf,
} from "./finding-totals.ts";
import { isBefore } from "./is-before.ts";
import { readingsOfItemsWithFindings } from "./item-readings.ts";
import { projectReworkOf } from "./project-rework.ts";
import type { Projects } from "./projects.ts";
import { reworkRunsOf, type WorkItemRework } from "./rework.ts";
import { sum } from "./sum.ts";
import { type SessionTime, sessionTimeOf, timeOnWorkItem } from "./times.ts";
import { measuredIn, type Overhead, overheadOf } from "./tool-calls.ts";
import { totalsByModelAndEffort, type UsageTotal } from "./usage-totals.ts";
import { rowsOf, type WorkItemRow } from "./work-item-rows.ts";
import { type WorkItem, workItemsIn } from "./work-items.ts";
import {
	type PeriodReading,
	periodOf,
	readWorkUpTo,
	type WorkReading,
} from "./work-reading.ts";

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
};

type Headline = Omit<
	ProjectTotals,
	| "from"
	| "to"
	| "rows"
	| "agents"
	| "defects"
	| "defectsFound"
	| "overhead"
	| "faultsCaught"
	| "findingsRejected"
	| "rework"
	| "faultsBy"
	| "finders"
>;

// Works a project's cost, time and defects out from its log, read once and up
// to one time.
export class Totals {
	readonly #log: EventLog;
	readonly #projects: Projects;
	readonly #silence: SilenceRule;

	constructor(log: EventLog, projects: Projects, silence: SilenceRule) {
		this.#log = log;
		this.#projects = projects;
		this.#silence = silence;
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
		const work = readWorkUpTo(events, this.#silence, period.to);
		const workItems = workItemsIn(events);
		const inPeriod = periodOf(work, period.from);
		const done = new Set(finishedIn(inPeriod.events));
		const defectsFound = defectsFoundIn(inPeriod.events);
		const readings = readingsOfItemsWithFindings(work);
		const findingTotals = findingTotalsOf(
			findingsRecordedIn(readings, period.from),
		);
		return {
			...period,
			...headlineOf(inPeriod, workItems),
			defectsFound: defectsFound.length,
			overhead: overheadOf(measuredIn(inPeriod.events), inPeriod.usage),
			faultsCaught: findingTotals.faultsCaught,
			findingsRejected: findingTotals.findingsRejected,
			rework: reworkIn(readings, period.from),
			rows: rowsOf(work, workItems, done),
			agents: agentRowsOf(work, period.from),
			defects: defectRowsOf(work, defectsFoundIn(inPeriod.events), workItems),
			faultsBy: findingTotals.faultsBy,
			finders: findingTotals.finders,
		};
	}
}

// The work items are all of the project's, whenever they were created.
function headlineOf(
	period: PeriodReading,
	workItems: readonly WorkItem[],
): Headline {
	const { usage } = period;
	const defectWorkingTimes = defectsIn(workItems).map(
		(defect) => timeOnWorkItem(period, defect.id).workingMs,
	);
	return {
		usage: totalsByModelAndEffort(usage),
		unassigned: totalsByModelAndEffort(
			usage.filter((entry) => entry.item === undefined),
		),
		time: {
			...sessionTimesOf(period),
			defectWorkingMs: sum(defectWorkingTimes),
		},
		itemsDone: finishedIn(period.events).length,
		defectsWorkedOn: defectWorkingTimes.filter((ms) => ms > 0).length,
	};
}

// The findings recorded in the period, numbered as the whole record has them.
function findingsRecordedIn(
	readings: ReadonlyMap<string, WorkReading>,
	from?: Temporal.Instant,
): FindingAndModels[] {
	return [...readings]
		.flatMap(([item, reading]) =>
			findingsAndModelsOnItem(reading.events, reading.runs, item),
		)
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

function sessionTimesOf(period: PeriodReading): SessionTime {
	const sessions = new Set(period.runs.map((run) => run.session));
	const times = [...sessions].map((session) => sessionTimeOf(period, session));
	return {
		workingMs: sum(times.map((time) => time.workingMs)),
		waitingMs: sum(times.map((time) => time.waitingMs)),
		unassignedWorkingMs: sum(times.map((time) => time.unassignedWorkingMs)),
	};
}

function defectsIn(workItems: readonly WorkItem[]): WorkItem[] {
	return workItems.filter((workItem) => workItem.kind === "defect");
}

// The defects filed in the period that are not archived. Whatever happened to
// one after it was filed is in the period too, which ends now.
function defectsFoundIn(events: readonly RecordedEvent[]): WorkItem[] {
	return defectsIn(workItemsIn(events)).filter(
		(defect) => defect.status !== "archived",
	);
}

// The work items marked done when the events were recorded. A work item does
// not keep when it was done.
function finishedIn(events: readonly RecordedEvent[]): string[] {
	return events.flatMap((event) =>
		event.kind === "item-finished" ? [event.details.item] : [],
	);
}
