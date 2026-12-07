import type { Claim, Claims } from "./claims.ts";
import type { NewEvent, RecordedEvent } from "./event.ts";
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
import type { WorkItemStatus, WorkItems } from "./work-items.ts";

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
		const retrospectives = this.getAll(project);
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
		const newest = this.getAll(project).at(-1);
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
		const underWay = findUnderWay(this.getAll(project));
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

	// In the order of their numbers.
	getAll(projectKey: string): readonly Retrospective[] {
		return this.#getAllIn(projectKey, this.#log.getEvents(projectKey));
	}

	#getAllIn(
		projectKey: string,
		events: readonly RecordedEvent[],
	): readonly Retrospective[] {
		const holders = holdersOf(this.#claims.getHeld(projectKey));
		return events
			.filter(isRetrospectiveStarted)
			.map((event) => this.#retrospectiveOf(event, holders));
	}

	#retrospectiveOf(
		{ details, actor, at }: RetrospectiveStartedEvent,
		holders: ReadonlyMap<string, number>,
	): Retrospective {
		const { item } = details;
		const heldBy = holders.get(item);
		return {
			number: details.retrospective,
			item,
			session: actor.session,
			startedAt: at,
			status: this.#workItems.get(item).status,
			...(heldBy === undefined ? {} : { heldBy }),
		};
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
		const newest = this.#getAllIn(projectKey, events).at(-1);
		if (newest?.status !== "started") {
			return undefined;
		}
		const { number, heldBy } = newest;
		return heldBy === undefined ? { number } : { number, heldBy };
	}
}

// Only the newest can be under way.
function findUnderWay(
	retrospectives: readonly Retrospective[],
): Retrospective | undefined {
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

function holdersOf(claims: readonly Claim[]): ReadonlyMap<string, number> {
	return new Map(claims.map(({ item, session }) => [item, session]));
}
