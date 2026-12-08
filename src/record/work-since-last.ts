import type { RecordedEvent, WorkItemKind } from "./event.ts";
import { countFindings, type FindingCounts } from "./fault-kinds-reading.ts";
import { findingsOfAllIn } from "./findings.ts";
import { groupBy } from "./group-by.ts";
import type { ProjectReadings } from "./project-readings.ts";
import type { Projects } from "./projects.ts";
import { type SignEvent, signEventsAfter } from "./retrospective-due.ts";
import {
	isRetrospectiveStarted,
	type RetrospectiveStartedEvent,
} from "./retrospective-started.ts";
import { findUnderWay } from "./retrospectives.ts";
import { UsageOnItems } from "./usage-on-items.ts";
import { spendOf } from "./usage-totals.ts";
import type { CauseRecording, WorkItem } from "./work-items.ts";
import type { WorkReading } from "./work-reading.ts";
import { WorkTimes } from "./work-times.ts";

// A defect that got its cause, with the titles now.
export type DefectWithCause = {
	readonly item: string;
	readonly title: string;
	readonly cause: string;
	readonly causeTitle: string;
};

// A work item finished, with its title and kind now. The money and the
// working time are absent when no run has usage on it.
export type FinishedWorkItem = FindingCounts & {
	readonly item: string;
	readonly title: string;
	readonly kind: WorkItemKind;
	readonly costUsd?: number;
	readonly workingMs?: number;
};

// The number of the retrospective the period starts at is absent when it
// starts when the project began.
export type WorkSinceLastReading = {
	readonly retrospective?: number;
	readonly defects: readonly DefectWithCause[];
	readonly workItems: readonly FinishedWorkItem[];
};

// The project's work items now, by their ids.
export type WorkItemsById = ReadonlyMap<string, WorkItem>;

// What a finished work item's figures are read from, once for all of them.
type Figures = {
	readonly usage: UsageOnItems;
	readonly times: WorkTimes;
	readonly findingCounts: ReadonlyMap<string, FindingCounts>;
};

const NO_FINDINGS: FindingCounts = { faultsCaught: 0, findingsRejected: 0 };

// What a period of the project's record read.
export type PeriodWork = Pick<WorkSinceLastReading, "defects" | "workItems">;

// The defects that got a cause and the work items finished since the last
// retrospective: the newest that is not under way. Both are in the order of
// their events, and a retrospective's own work item is in neither.
export class WorkSinceLast {
	readonly #projects: Projects;
	readonly #readings: ProjectReadings;

	constructor(projects: Projects, readings: ProjectReadings) {
		this.#projects = projects;
		this.#readings = readings;
	}

	getOf(project: string): WorkSinceLastReading {
		this.#projects.get(project);
		const work = this.#readings.readWork(project);
		const workItems = byId(this.#readings.getWorkItems(project));
		const start = findPeriodStart(work.events, workItems);
		return {
			...(start === undefined
				? {}
				: { retrospective: start.details.retrospective }),
			...workInPeriod(work, workItems, signEventsAfter(work.events, start)),
		};
	}
}

// The defects that got a cause and the work items finished in the sign events
// of a period, one entry for each time a work item was finished.
export function workInPeriod(
	work: WorkReading,
	workItems: WorkItemsById,
	signEvents: readonly SignEvent[],
): PeriodWork {
	const figures = figuresOf(work);
	return {
		defects: defectsIn(signEvents, workItems),
		workItems: finishedIn(signEvents, workItems).map((workItem) =>
			finishedOf(workItem, figures),
		),
	};
}

export function byId(workItems: readonly WorkItem[]): WorkItemsById {
	return new Map(workItems.map((workItem) => [workItem.id, workItem]));
}

// The start of the newest retrospective that is not under way, absent when
// there is none.
function findPeriodStart(
	events: readonly RecordedEvent[],
	workItems: WorkItemsById,
): RetrospectiveStartedEvent | undefined {
	const starts = events.filter(isRetrospectiveStarted).map((start) => ({
		start,
		status: getWorkItem(workItems, start.details.item).status,
	}));
	const underWay = findUnderWay(starts);
	return starts.filter((standing) => standing !== underWay).at(-1)?.start;
}

// Every work item the log names is recorded.
export function getWorkItem(workItems: WorkItemsById, item: string): WorkItem {
	const workItem = workItems.get(item);
	if (workItem === undefined) {
		throw new Error(`Work item ${item} is named in the log, not recorded.`);
	}
	return workItem;
}

// A defect whose cause was recorded more than once is listed once, at the
// place of its newest cause and with that cause.
function defectsIn(
	signEvents: readonly SignEvent[],
	workItems: WorkItemsById,
): DefectWithCause[] {
	const newestByDefect = new Map<string, CauseRecording>();
	for (const event of signEvents) {
		if (event.kind === "cause-recorded") {
			newestByDefect.delete(event.details.item);
			newestByDefect.set(event.details.item, event.details);
		}
	}
	return [...newestByDefect.values()].map((recording) =>
		defectOf(recording, workItems),
	);
}

function defectOf(
	{ item, cause }: CauseRecording,
	workItems: WorkItemsById,
): DefectWithCause {
	return {
		item,
		title: getWorkItem(workItems, item).title,
		cause,
		causeTitle: getWorkItem(workItems, cause).title,
	};
}

function finishedIn(
	signEvents: readonly SignEvent[],
	workItems: WorkItemsById,
): WorkItem[] {
	return signEvents.flatMap((event) =>
		event.kind === "item-finished"
			? [getWorkItem(workItems, event.details.item)]
			: [],
	);
}

function figuresOf(work: WorkReading): Figures {
	const counts = groupBy(findingsOfAllIn(work.events), ({ item }) => item);
	return {
		usage: new UsageOnItems(work.runs),
		times: new WorkTimes(work),
		findingCounts: new Map(
			[...counts].map(([item, findings]) => [item, countFindings(findings)]),
		),
	};
}

function finishedOf(
	{ id: item, title, kind }: WorkItem,
	figures: Figures,
): FinishedWorkItem {
	return {
		item,
		title,
		kind,
		...moneyAndTimeOf(item, figures),
		...(figures.findingCounts.get(item) ?? NO_FINDINGS),
	};
}

// All the money spent on the work item, sub-agents included, and the working
// time of the sessions that held it, inside their claims. Neither when no run
// has usage on it, as the Item page then has no data.
function moneyAndTimeOf(
	item: string,
	{ usage, times }: Figures,
): Pick<FinishedWorkItem, "costUsd" | "workingMs"> {
	const usageOnItem = usage.of(item);
	if (usageOnItem.length === 0) {
		return {};
	}
	return {
		costUsd: spendOf(usageOnItem).costUsd,
		workingMs: times.getOnWorkItem(item).workingMs,
	};
}
