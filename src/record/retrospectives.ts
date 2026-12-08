import type { Claim, Claims } from "./claims.ts";
import type { Actor, NewEvent, RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import type {
	FaultKinds,
	KindsAndUnsorted,
	NewFaultKind,
	NewSorting,
	Sorting,
} from "./fault-kinds.ts";
import type { FaultKind, Unsorted } from "./fault-kinds-reading.ts";
import { NoRetrospectiveUnderWayError } from "./no-retrospective-under-way-error.ts";
import { projectKeyOf } from "./project-key-of.ts";
import { findDueIn, type RetrospectiveDue } from "./retrospective-due.ts";
import { RetrospectiveNotHeldError } from "./retrospective-not-held-error.ts";
import {
	isRetrospectiveStarted,
	type RetrospectiveStartedEvent,
} from "./retrospective-started.ts";
import type { Sessions } from "./sessions.ts";
import type {
	KindsSuggestionsAndUnsorted,
	NewSuggestion,
	NewSuggestionState,
	Suggestions,
} from "./suggestions.ts";
import type { RecordedSuggestion, Suggestion } from "./suggestions-reading.ts";
import {
	namesWorkItem,
	type WorkItem,
	type WorkItemStatus,
	type WorkItems,
} from "./work-items.ts";

// The same for every retrospective's work item.
const DESCRIPTION = `An agent reads the project's record and changes how the agents work.

You get: the faults caught sorted into kinds, the changes made before judged, and at most three new changes to the agents' rules, each in a commit you can read and undo. Without it, the same kinds of fault come back from one work item to the next.`;

export type Retrospective = {
	// Counted within its project, from 1, in the order they were started.
	readonly number: number;
	readonly item: string;
	// The session that started it, never one that took it over.
	readonly session: number;
	readonly startedAt: Temporal.Instant;
	readonly status: WorkItemStatus;
	// The session that holds its work item now, absent when none does.
	readonly heldBy?: number;
	// The whole closing note of its work item, as recorded, when it is done
	// and has one.
	readonly summary?: string;
};

// How the session that starts came to hold the retrospective.
export type RetrospectiveBegun = "new" | "taken-over" | "already-held";

export type RetrospectiveStart = {
	readonly retrospective: Retrospective;
	readonly begun: RetrospectiveBegun;
};

export type RetrospectiveUnderWay = Pick<Retrospective, "number" | "heldBy">;

// Never both: one under way is never due.
export type RetrospectiveForBriefing =
	| { readonly due: RetrospectiveDue }
	| { readonly underWay: RetrospectiveUnderWay };

export type NewRetrospectiveStart = {
	readonly project: string;
	readonly session: number;
};

export type RetrospectiveCollaborators = {
	readonly log: EventLog;
	readonly workItems: WorkItems;
	readonly sessions: Sessions;
	readonly claims: Claims;
	readonly faultKinds: FaultKinds;
	readonly suggestions: Suggestions;
};

// The session that writes, and its project.
type Writer = { readonly project: string; readonly session: number };

// A project's retrospectives. A start begins a new one, or hands the one under
// way to the session that starts. Under way is the newest, while its work item
// is started. Only the session that holds the one under way makes kinds of
// fault, sorts findings into them, makes suggestions and sets their states.
export class Retrospectives {
	readonly #log: EventLog;
	readonly #workItems: WorkItems;
	readonly #sessions: Sessions;
	readonly #claims: Claims;
	readonly #faultKinds: FaultKinds;
	readonly #suggestions: Suggestions;

	constructor({
		log,
		workItems,
		sessions,
		claims,
		faultKinds,
		suggestions,
	}: RetrospectiveCollaborators) {
		this.#log = log;
		this.#workItems = workItems;
		this.#sessions = sessions;
		this.#claims = claims;
		this.#faultKinds = faultKinds;
		this.#suggestions = suggestions;
	}

	start(call: NewRetrospectiveStart): RetrospectiveStart {
		const begun = this.#begin(call);
		return { retrospective: this.#getNewest(call.project), begun };
	}

	#begin({ project, session }: NewRetrospectiveStart): RetrospectiveBegun {
		this.#sessions.requireNotEnded(project, session);
		const retrospectives = this.#getAllWithoutSummaries(project);
		const underWay = findUnderWay(retrospectives);
		if (underWay !== undefined) {
			return this.#takeOver(underWay, session);
		}
		this.#startNew({ project, session }, retrospectives.length + 1);
		return "new";
	}

	// A held work item is refused by the claim.
	#takeOver(underWay: Retrospective, session: number): RetrospectiveBegun {
		if (underWay.heldBy === session) {
			return "already-held";
		}
		this.#claims.begin({ item: underWay.item, session });
		return "taken-over";
	}

	#startNew({ project, session }: NewRetrospectiveStart, number: number): void {
		const { id, events } = this.#claims.draftBeginOnNewItem(
			{
				project,
				kind: "task",
				title: `Retrospective ${number}`,
				description: DESCRIPTION,
			},
			session,
		);
		this.#log.addAll([...events, startedEvent({ number, item: id, session })]);
	}

	// Read back from the log, so that its time is the one recorded. A start
	// always leaves one.
	#getNewest(project: string): Retrospective {
		const newest = this.#getAllWithoutSummaries(project).at(-1);
		if (newest === undefined) {
			throw new Error(`Project ${project} has no retrospective after a start.`);
		}
		return newest;
	}

	makeKind(newKind: NewFaultKind): FaultKind {
		this.#getHeldBy(newKind);
		return this.#faultKinds.make(newKind);
	}

	sort(sorting: NewSorting): Sorting {
		this.#getHeldBy(sorting);
		return this.#faultKinds.sort(sorting);
	}

	suggest(newSuggestion: NewSuggestion): RecordedSuggestion {
		const { number } = this.#getHeldBy(newSuggestion);
		return this.#suggestions.make(newSuggestion, number);
	}

	setState(newState: NewSuggestionState): RecordedSuggestion {
		const { number } = this.#getHeldBy(newState);
		return this.#suggestions.setState(newState, number);
	}

	// The project, then the session, then the retrospective.
	#getHeldBy({ project, session }: Writer): Retrospective {
		this.#sessions.requireNotEnded(project, session);
		const underWay = findUnderWay(this.#getAllWithoutSummaries(project));
		if (underWay === undefined) {
			throw new NoRetrospectiveUnderWayError(project);
		}
		if (underWay.heldBy !== session) {
			throw new RetrospectiveNotHeldError(session, underWay);
		}
		return underWay;
	}

	getKinds(projectKey: string): readonly FaultKind[] {
		return this.#faultKinds.getKinds(projectKey);
	}

	getUnsorted(projectKey: string): Unsorted {
		return this.#faultKinds.getUnsorted(projectKey);
	}

	getKindsAndUnsorted(projectKey: string): KindsAndUnsorted {
		return this.#faultKinds.getKindsAndUnsorted(projectKey);
	}

	// In the order of their numbers.
	getSuggestions(projectKey: string): readonly Suggestion[] {
		return this.#suggestions.getAll(projectKey);
	}

	// Those in effect, not judged yet.
	getSuggestionsWatched(projectKey: string): readonly Suggestion[] {
		return this.#suggestions.getWatched(projectKey);
	}

	// From one read of the project's events.
	getKindsSuggestionsAndUnsorted(
		projectKey: string,
	): KindsSuggestionsAndUnsorted {
		return this.#suggestions.getWithKindsAndUnsorted(projectKey);
	}

	// In the order of their numbers. The summaries come from the same read of
	// the project's events, not from one read for each retrospective.
	getAll(projectKey: string): readonly Retrospective[] {
		const events = this.#log.getEvents(projectKey);
		return this.#getAllIn(projectKey, events).map((retrospective) =>
			withSummaryIn(retrospective, events),
		);
	}

	// For the checks of a write and the start's own answer, which name no
	// summary.
	#getAllWithoutSummaries(projectKey: string): readonly Retrospective[] {
		return this.#getAllIn(projectKey, this.#log.getEvents(projectKey));
	}

	// Without their summaries.
	#getAllIn(
		projectKey: string,
		events: readonly RecordedEvent[],
	): readonly Retrospective[] {
		const standing: Standing = {
			holders: holdersOf(this.#claims.getHeld(projectKey)),
			statuses: statusesOf(this.#workItems.getAllWithArchived(projectKey)),
		};
		return events
			.filter(isRetrospectiveStarted)
			.map((event) => retrospectiveOf(event, standing));
	}

	// The number of the retrospective that has the work item as its own,
	// absent for any other work item.
	findNumberOfItem(item: string): number | undefined {
		return this.#log
			.getEvents(projectKeyOf(item))
			.filter(isRetrospectiveStarted)
			.find(({ details }) => details.item === item)?.details.retrospective;
	}

	findDue(projectKey: string): RetrospectiveDue | undefined {
		const events = this.#log.getEvents(projectKey);
		return this.#findUnderWay(projectKey, events) === undefined
			? findDueIn(events)
			: undefined;
	}

	findForBriefing(projectKey: string): RetrospectiveForBriefing | undefined {
		const events = this.#log.getEvents(projectKey);
		const underWay = this.#findUnderWay(projectKey, events);
		if (underWay !== undefined) {
			return { underWay };
		}
		const due = findDueIn(events);
		return due === undefined ? undefined : { due };
	}

	#findUnderWay(
		projectKey: string,
		events: readonly RecordedEvent[],
	): RetrospectiveUnderWay | undefined {
		const underWay = findUnderWay(this.#getAllIn(projectKey, events));
		if (underWay === undefined) {
			return undefined;
		}
		const { number, heldBy } = underWay;
		return heldBy === undefined ? { number } : { number, heldBy };
	}
}

// Under way: the newest retrospective, while its work item is started. Only
// the newest can be. Given in the order of their numbers.
export function findUnderWay<
	WithStatus extends { readonly status: WorkItemStatus },
>(retrospectives: readonly WithStatus[]): WithStatus | undefined {
	const newest = retrospectives.at(-1);
	return newest?.status === "started" ? newest : undefined;
}

function startedEvent({
	number,
	item,
	session,
}: Pick<Retrospective, "number" | "item" | "session">): NewEvent {
	return {
		project: projectKeyOf(item),
		actor: { kind: "session", session },
		kind: "retrospective-started",
		details: { retrospective: number, item },
	};
}

// Where the project's work items stand now: the session that holds each held
// one, and the status of each, by its id.
type Standing = {
	readonly holders: ReadonlyMap<string, number>;
	readonly statuses: ReadonlyMap<string, WorkItemStatus>;
};

function retrospectiveOf(
	{ details, actor, at }: RetrospectiveStartedEvent,
	{ holders, statuses }: Standing,
): Retrospective {
	const { item } = details;
	const heldBy = holders.get(item);
	return {
		number: details.retrospective,
		item,
		session: actor.session,
		startedAt: at,
		status: getStatus(statuses, item),
		...(heldBy === undefined ? {} : { heldBy }),
	};
}

// A retrospective's work item is created with its start.
function getStatus(
	statuses: ReadonlyMap<string, WorkItemStatus>,
	item: string,
): WorkItemStatus {
	const status = statuses.get(item);
	if (status === undefined) {
		throw new Error(`The retrospective's work item ${item} is not recorded.`);
	}
	return status;
}

function statusesOf(
	workItems: readonly WorkItem[],
): ReadonlyMap<string, WorkItemStatus> {
	return new Map(workItems.map(({ id, status }) => [id, status]));
}

function holdersOf(claims: readonly Claim[]): ReadonlyMap<string, number> {
	return new Map(claims.map(({ item, session }) => [item, session]));
}

function withSummaryIn(
	retrospective: Retrospective,
	events: readonly RecordedEvent[],
): Retrospective {
	if (retrospective.status !== "done") {
		return retrospective;
	}
	const history = events.filter((event) =>
		namesWorkItem(event, retrospective.item),
	);
	const summary = findClosingNoteIn(history);
	return summary === undefined ? retrospective : { ...retrospective, summary };
}

// The closing note as the Item page finds it: one event back from the last
// item-finished, and one more over a defect's cause-recorded, which a finish
// records between its note and itself. The note reached is the closing note
// when the session that finished added it, by a handoff too.
function findClosingNoteIn(
	history: readonly RecordedEvent[],
): string | undefined {
	const finishedAt = history.findLastIndex(
		(event) => event.kind === "item-finished",
	);
	const finished = history[finishedAt];
	if (finished === undefined) {
		return undefined;
	}
	const stepsBack = history[finishedAt - 1]?.kind === "cause-recorded" ? 2 : 1;
	const reached = history[finishedAt - stepsBack];
	return reached?.kind === "note-added" &&
		isSameSession(reached.actor, finished.actor)
		? reached.details.text
		: undefined;
}

function isSameSession(one: Actor, other: Actor): boolean {
	return (
		one.kind === "session" &&
		other.kind === "session" &&
		one.session === other.session
	);
}
