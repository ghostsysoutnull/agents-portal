import type { RecordedEvent } from "./event.ts";
import { FaultKindsReading } from "./fault-kinds-reading.ts";
import type { ProjectReadings } from "./project-readings.ts";
import type { Projects } from "./projects.ts";
import { signEventsAfter } from "./retrospective-due.ts";
import {
	historyOfRetrospective,
	type RetrospectiveHistoryEntry,
} from "./retrospective-history.ts";
import {
	type KindOfRetrospective,
	kindsOfRetrospective,
} from "./retrospective-kinds.ts";
import { RetrospectiveSpans } from "./retrospective-spans.ts";
import { isRetrospectiveStarted } from "./retrospective-started.ts";
import {
	type JudgedSuggestion,
	type SuggestionOfRetrospective,
	suggestionsOfRetrospective,
} from "./retrospective-suggestions.ts";
import {
	findUnderWay,
	type Retrospective,
	type Retrospectives,
} from "./retrospectives.ts";
import { UnknownRetrospectiveError } from "./unknown-retrospective-error.ts";
import { WorkItemFigures } from "./work-item-figures.ts";
import type { WorkReading } from "./work-reading.ts";
import {
	byId,
	type PeriodWork,
	type WorkItemsById,
	workInPeriod,
} from "./work-since-last.ts";

// What the retrospective read: the work of the period that ended at its start.
// `from` is the number of the retrospective the period starts at, absent when
// it starts when the project began.
export type RetrospectiveRead = PeriodWork & { readonly from?: number };

// `underWay` is there only when it is the newest and its work item is
// started: an older one brought back is not under way.
export type RetrospectiveDetail = {
	readonly retrospective: Retrospective & { readonly underWay?: true };
	readonly read: RetrospectiveRead;
	readonly kinds: readonly KindOfRetrospective[];
	readonly suggestions: readonly SuggestionOfRetrospective[];
	readonly judged: readonly JudgedSuggestion[];
	readonly history: readonly RetrospectiveHistoryEntry[];
};

// One retrospective: what it read, what it sorted, what it suggested and
// judged, and its history. The project's events are read once, and its runs
// once.
export class RetrospectiveDetails {
	readonly #projects: Projects;
	readonly #readings: ProjectReadings;
	readonly #retrospectives: Retrospectives;

	constructor(
		projects: Projects,
		readings: ProjectReadings,
		retrospectives: Retrospectives,
	) {
		this.#projects = projects;
		this.#readings = readings;
		this.#retrospectives = retrospectives;
	}

	getOf(project: string, number: number): RetrospectiveDetail {
		this.#projects.get(project);
		const retrospective = this.#getRetrospective(project, number);
		const work = this.#readings.readWork(project);
		const workItems = byId(this.#readings.getWorkItems(project));
		const spans = new RetrospectiveSpans(work.events);
		const kinds = new FaultKindsReading(project, work.events);
		return {
			retrospective,
			read: readBefore(number, work, workItems),
			kinds: kindsOfRetrospective(number, {
				spans,
				workItems,
				runs: work.runs,
			}),
			...suggestionsOfRetrospective(number, project, {
				spans,
				kinds,
				figuresAsJudged: this.#readings,
			}),
			history: historyOfRetrospective(number, retrospective.item, spans),
		};
	}

	#getRetrospective(
		project: string,
		number: number,
	): RetrospectiveDetail["retrospective"] {
		const all = this.#retrospectives.getAll(project);
		const found = all.find((each) => each.number === number);
		if (found === undefined) {
			throw new UnknownRetrospectiveError(project, number);
		}
		return findUnderWay(all) === found ? { ...found, underWay: true } : found;
	}
}

// The work of the period before the retrospective's start. Its start is in
// the events: the retrospective is one of the project's.
function readBefore(
	number: number,
	work: WorkReading,
	workItems: WorkItemsById,
): RetrospectiveRead {
	const startedAt = (start: RecordedEvent) =>
		isRetrospectiveStarted(start) && start.details.retrospective === number;
	const before = work.events.slice(0, work.events.findIndex(startedAt));
	const previous = before
		.filter(isRetrospectiveStarted)
		.find(({ details }) => details.retrospective === number - 1);
	return {
		...(previous === undefined ? {} : { from: number - 1 }),
		...workInPeriod(
			new WorkItemFigures(work),
			workItems,
			signEventsAfter(before, previous),
		),
	};
}
