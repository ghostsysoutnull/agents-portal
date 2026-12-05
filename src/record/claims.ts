import type { NewEvent, RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { projectKeyOf } from "./project-key-of.ts";
import type { Sessions } from "./sessions.ts";
import { WorkItemDoneError } from "./work-item-done-error.ts";
import { WorkItemHeldError } from "./work-item-held-error.ts";
import type { NewWorkItem, WorkItems } from "./work-items.ts";

export type Claim = {
	readonly item: string;
	readonly session: number;
	readonly beganAt: Temporal.Instant;
};

export type NewClaim = {
	readonly item: string;
	readonly session: number;
};

export class Claims {
	readonly #log: EventLog;
	readonly #workItems: WorkItems;
	readonly #sessions: Sessions;

	constructor(log: EventLog, workItems: WorkItems, sessions: Sessions) {
		this.#log = log;
		this.#workItems = workItems;
		this.#sessions = sessions;
	}

	begin({ item, session }: NewClaim): void {
		const project = projectKeyOf(item);
		const workItem = this.#workItems.get(item);
		this.#sessions.get(project, session);
		if (workItem.status === "done") {
			throw new WorkItemDoneError(item);
		}
		const holder = this.#findHolder(project, item);
		if (holder === undefined) {
			this.#log.add(claimEvent(item, session));
		} else if (holder !== session) {
			throw new WorkItemHeldError(item, holder);
		}
	}

	// Answers with the id because the caller has no other way to learn it.
	beginOnNewItem(newWorkItem: NewWorkItem, session: number): string {
		this.#sessions.get(newWorkItem.project, session);
		const created = this.#workItems.draftCreation(newWorkItem, {
			kind: "session",
			session,
		});
		this.#log.addAll([created.event, claimEvent(created.id, session)]);
		return created.id;
	}

	getHeld(projectKey: string): readonly Claim[] {
		// Reading the work items is what refuses a project that does not exist.
		this.#workItems.getAll(projectKey);
		return claimsHeldAfter(this.#log.getEvents(projectKey));
	}

	#findHolder(project: string, item: string): number | undefined {
		return this.getHeld(project).find((claim) => claim.item === item)?.session;
	}
}

function claimEvent(item: string, session: number): NewEvent {
	return {
		project: projectKeyOf(item),
		actor: { kind: "session", session },
		kind: "item-claimed",
		details: { item },
	};
}

type ClaimsBySession = Map<number, Claim>;

// Read from the events alone: the session that claimed need not exist.
function claimsHeldAfter(events: readonly RecordedEvent[]): Claim[] {
	const heldBySession: ClaimsBySession = new Map();
	for (const event of events) {
		if (event.kind === "item-claimed" && event.actor.kind === "session") {
			recordClaim(heldBySession, event.actor.session, event);
		} else if (event.kind === "item-finished") {
			endClaimsOn(heldBySession, event.details.item);
		}
	}
	return [...heldBySession.values()];
}

// A claim repeated on the item already held goes on as it was.
function recordClaim(
	heldBySession: ClaimsBySession,
	session: number,
	event: RecordedEvent & { kind: "item-claimed" },
): void {
	const { item } = event.details;
	if (heldBySession.get(session)?.item !== item) {
		heldBySession.delete(session);
		heldBySession.set(session, { item, session, beganAt: event.at });
	}
}

function endClaimsOn(heldBySession: ClaimsBySession, item: string): void {
	for (const [session, claim] of heldBySession) {
		if (claim.item === item) {
			heldBySession.delete(session);
		}
	}
}
