import type { RecordedEvent, WorkItemKind } from "./event.ts";
import type { FindingCounts } from "./fault-kinds-reading.ts";
import type { ProjectReadings } from "./project-readings.ts";
import type { Projects } from "./projects.ts";
import { type SignEvent, signEventsAfter } from "./retrospective-due.ts";
import {
	isRetrospectiveStarted,
	type RetrospectiveStartedEvent,
} from "./retrospective-started.ts";
import { findUnderWay } from "./retrospectives.ts";
import { type MoneyAndTime, WorkItemFigures } from "./work-item-figures.ts";
import type { CauseRecording, WorkItem } from "./work-items.ts";

// A defect that got its cause, with the titles now.
export type DefectWithCause = {
	readonly item: string;
	readonly title: string;
	readonly cause: string;
	readonly causeTitle: string;
};

// A work item finished, with its title and kind now. The money and the
// working time are absent when no run has usage on it.
export type FinishedWorkItem = FindingCounts &
	MoneyAndTime & {
		readonly item: string;
		readonly title: string;
		readonly kind: WorkItemKind;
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
			...workInPeriod(
				new WorkItemFigures(work),
				workItems,
				signEventsAfter(work.events, start),
			),
		};
	}
}

// The defects that got a cause and the work items finished in the sign events
// of a period, one entry for each time a work item was finished. The figures
// are given, so that they are worked out once for any number of periods.
export function workInPeriod(
	figures: WorkItemFigures,
	workItems: WorkItemsById,
	signEvents: readonly SignEvent[],
): PeriodWork {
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

function finishedOf(
	{ id: item, title, kind }: WorkItem,
	figures: WorkItemFigures,
): FinishedWorkItem {
	return {
		item,
		title,
		kind,
		...figures.getMoneyAndTime(item),
		...figures.countFindings(item),
	};
}
