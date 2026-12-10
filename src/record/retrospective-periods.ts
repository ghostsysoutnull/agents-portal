import { sum } from "../sum.ts";
import type { RecordedEvent } from "./event.ts";
import type { ProjectReadings } from "./project-readings.ts";
import type { Projects } from "./projects.ts";
import { type SignEvent, signEventsAfter } from "./retrospective-due.ts";
import {
	isRetrospectiveStarted,
	type RetrospectiveStartedEvent,
} from "./retrospective-started.ts";
import {
	countSuggestionsIn,
	NO_SUGGESTIONS,
	type SuggestionCounts,
} from "./suggestion-counts.ts";
import { type MoneyAndTime, WorkItemFigures } from "./work-item-figures.ts";
import type { WorkItem } from "./work-items.ts";
import {
	byId,
	type FinishedWorkItem,
	type WorkItemsById,
	workInPeriod,
} from "./work-since-last.ts";

// The finder whose faults are counted apart, named word for word.
const HUMAN = "human";

// The retrospective a period starts at: its work item's money and working
// time now, absent when it has no usage, and its suggestions by state now.
export type PeriodRetrospective = MoneyAndTime & {
	readonly number: number;
	readonly item: string;
	readonly suggestions: SuggestionCounts;
};

// Counts and sums, never a rate. The money and the working time are those of
// the work items with usage, `withUsage` of them.
export type RetrospectivePeriod = {
	readonly workItems: number;
	readonly withUsage: number;
	readonly costUsd: number;
	readonly workingMs: number;
	readonly faultsCaught: number;
	readonly faultsByHuman: number;
	readonly defectsCaused: number;
	// Absent for the work before the first retrospective.
	readonly retrospective?: PeriodRetrospective;
};

// What every period's figures are read from, worked out once for them all.
type PeriodSources = {
	readonly figures: WorkItemFigures;
	readonly workItems: WorkItemsById;
	// How many work items have each work item as their cause now.
	readonly defectsByCause: ReadonlyMap<string, number>;
	readonly suggestions: ReadonlyMap<number, SuggestionCounts>;
};

// The work finished before the first retrospective, then after each one, in
// the order of their numbers, up to the next one's start or to now. The
// project's events are read once, and its runs once.
export class RetrospectivePeriods {
	readonly #projects: Projects;
	readonly #readings: ProjectReadings;

	constructor(projects: Projects, readings: ProjectReadings) {
		this.#projects = projects;
		this.#readings = readings;
	}

	// None when the project has no retrospective.
	getOf(project: string): RetrospectivePeriod[] {
		this.#projects.get(project);
		const work = this.#readings.readWork(project);
		const starts = work.events.filter(isRetrospectiveStarted);
		if (starts.length === 0) {
			return [];
		}
		const workItems = this.#readings.getWorkItems(project);
		const sources: PeriodSources = {
			figures: new WorkItemFigures(work),
			workItems: byId(workItems),
			defectsByCause: countDefectsByCause(workItems),
			suggestions: countSuggestionsIn(work.events),
		};
		return signEventsByPeriod(work.events, starts).map((signEvents, index) =>
			periodOf(signEvents, starts[index - 1], sources),
		);
	}
}

function countDefectsByCause(
	workItems: readonly WorkItem[],
): Map<string, number> {
	const counts = new Map<string, number>();
	for (const { cause } of workItems) {
		if (cause !== undefined) {
			counts.set(cause, (counts.get(cause) ?? 0) + 1);
		}
	}
	return counts;
}

// The sign events before the first start, then those after each start up to
// the next one, in the log's order. The work item of any retrospective is in
// none.
function signEventsByPeriod(
	events: readonly RecordedEvent[],
	starts: readonly RetrospectiveStartedEvent[],
): SignEvent[][] {
	const periods: SignEvent[][] = [[], ...starts.map(() => [])];
	let period = 0;
	for (const event of signEventsAfter(events, undefined)) {
		while (period < starts.length && isAfter(event, starts[period])) {
			period += 1;
		}
		periods[period]?.push(event);
	}
	return periods;
}

function isAfter(event: RecordedEvent, start?: RecordedEvent): boolean {
	return start !== undefined && event.sequence > start.sequence;
}

function periodOf(
	signEvents: readonly SignEvent[],
	start: RetrospectiveStartedEvent | undefined,
	sources: PeriodSources,
): RetrospectivePeriod {
	const { workItems } = workInPeriod(
		sources.figures,
		sources.workItems,
		signEvents,
	);
	return {
		...countsOf(workItems, sources),
		...(start === undefined
			? {}
			: { retrospective: retrospectiveOf(start, sources) }),
	};
}

function countsOf(
	finished: readonly FinishedWorkItem[],
	{ figures, defectsByCause }: PeriodSources,
): Omit<RetrospectivePeriod, "retrospective"> {
	const withUsage = finished.flatMap(usageOf);
	const items = new Set(finished.map(({ item }) => item));
	return {
		workItems: finished.length,
		withUsage: withUsage.length,
		costUsd: sum(withUsage.map(({ costUsd }) => costUsd)),
		workingMs: sum(withUsage.map(({ workingMs }) => workingMs)),
		faultsCaught: sum(finished.map(({ faultsCaught }) => faultsCaught)),
		faultsByHuman: sum(
			finished.map(({ item }) => figures.countFaultsFoundBy(item, HUMAN)),
		),
		defectsCaused: sum([...items].map((item) => defectsByCause.get(item) ?? 0)),
	};
}

// None when the work item has no usage.
function usageOf({
	costUsd,
	workingMs,
}: MoneyAndTime): Required<MoneyAndTime>[] {
	return costUsd === undefined || workingMs === undefined
		? []
		: [{ costUsd, workingMs }];
}

function retrospectiveOf(
	{ details: { retrospective, item } }: RetrospectiveStartedEvent,
	{ figures, suggestions }: PeriodSources,
): PeriodRetrospective {
	return {
		number: retrospective,
		item,
		...figures.getMoneyAndTime(item),
		suggestions: suggestions.get(retrospective) ?? NO_SUGGESTIONS,
	};
}
