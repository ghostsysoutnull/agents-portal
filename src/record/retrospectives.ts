import type { Claim, Claims } from "./claims.ts";
import type { NewEvent, RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { projectKeyOf } from "./project-key-of.ts";
import type { Sessions } from "./sessions.ts";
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

export type NewRetrospectiveStart = {
	readonly project: string;
	readonly session: number;
};

export type RetrospectiveCollaborators = {
	readonly log: EventLog;
	readonly workItems: WorkItems;
	readonly sessions: Sessions;
	readonly claims: Claims;
};

type StartedEvent = RecordedEvent & {
	readonly kind: "retrospective-started";
	readonly actor: { readonly kind: "session"; readonly session: number };
};

// Starts a project's retrospective, or hands the one under way to the session
// that starts. Under way is the newest, while its work item is started.
export class Retrospectives {
	readonly #log: EventLog;
	readonly #workItems: WorkItems;
	readonly #sessions: Sessions;
	readonly #claims: Claims;

	constructor({
		log,
		workItems,
		sessions,
		claims,
	}: RetrospectiveCollaborators) {
		this.#log = log;
		this.#workItems = workItems;
		this.#sessions = sessions;
		this.#claims = claims;
	}

	start(call: NewRetrospectiveStart): RetrospectiveStart {
		const begun = this.#begin(call);
		return { retrospective: this.#getNewest(call.project), begun };
	}

	#begin({ project, session }: NewRetrospectiveStart): RetrospectiveBegun {
		this.#sessions.requireNotEnded(project, session);
		const retrospectives = this.getAll(project);
		const newest = retrospectives.at(-1);
		if (newest?.status === "started") {
			return this.#takeOver(newest, session);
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

	// In the order of their numbers.
	getAll(projectKey: string): readonly Retrospective[] {
		const holders = holdersOf(this.#claims.getHeld(projectKey));
		return this.#log
			.getEvents(projectKey)
			.filter(isStarted)
			.map((event) => this.#retrospectiveOf(event, holders));
	}

	#retrospectiveOf(
		{ details, actor, at }: StartedEvent,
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

function isStarted(event: RecordedEvent): event is StartedEvent {
	return (
		event.kind === "retrospective-started" && event.actor.kind === "session"
	);
}

function holdersOf(claims: readonly Claim[]): ReadonlyMap<string, number> {
	return new Map(claims.map(({ item, session }) => [item, session]));
}
