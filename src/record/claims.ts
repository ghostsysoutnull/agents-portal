import { CauseNotStatedError } from "./cause-not-stated-error.ts";
import type { Actor, NewEvent, RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { InvalidCauseError } from "./invalid-cause-error.ts";
import { NotADefectError } from "./not-a-defect-error.ts";
import { noteEvent } from "./notes.ts";
import { projectKeyOf } from "./project-key-of.ts";
import type { Sessions } from "./sessions.ts";
import { WorkItemDoneError } from "./work-item-done-error.ts";
import { WorkItemHeldError } from "./work-item-held-error.ts";
import { WorkItemNotHeldError } from "./work-item-not-held-error.ts";
import type { NewWorkItem, WorkItem, WorkItems } from "./work-items.ts";

export type Claim = {
	readonly item: string;
	readonly session: number;
	readonly beganAt: Temporal.Instant;
};

export type NewClaim = {
	readonly item: string;
	readonly session: number;
};

export type Finish = {
	readonly item: string;
	readonly session: number;
	readonly closingNote?: string;
	// The id of the work item that caused a defect, or this word.
	readonly cause?: string;
};

const CAUSE_UNKNOWN = "unknown";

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

	finish(finish: Finish): void {
		const { item, session } = finish;
		const workItem = this.#workItems.get(item);
		this.#sessions.get(projectKeyOf(item), session);
		this.#requireHeldBy(session, item);
		this.#requireCauseFit(workItem, finish.cause);
		this.#log.addAll(finishEvents(finish));
	}

	getHeld(projectKey: string): readonly Claim[] {
		// Reading the work items is what refuses a project that does not exist.
		this.#workItems.getAll(projectKey);
		return claimsHeldAfter(this.#log.getEvents(projectKey));
	}

	#requireHeldBy(session: number, item: string): void {
		if (this.#findHolder(projectKeyOf(item), item) !== session) {
			throw new WorkItemNotHeldError(item, session);
		}
	}

	#requireCauseFit(workItem: WorkItem, cause: string | undefined): void {
		if (workItem.kind !== "defect") {
			requireNoCause(workItem.id, cause);
		} else if (cause === undefined) {
			throw new CauseNotStatedError(workItem.id);
		} else if (cause !== CAUSE_UNKNOWN) {
			this.#requireCauseInSameProject(workItem.id, cause);
		}
	}

	#requireCauseInSameProject(item: string, cause: string): void {
		const isOwnProject = projectKeyOf(cause) === projectKeyOf(item);
		if (cause === item || !isOwnProject) {
			throw new InvalidCauseError(item, cause);
		}
		this.#workItems.get(cause);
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

function requireNoCause(item: string, cause: string | undefined): void {
	if (cause !== undefined) {
		throw new NotADefectError(item);
	}
}

function finishEvents(finish: Finish): NewEvent[] {
	const { item, session, closingNote, cause } = finish;
	const actor: Actor = { kind: "session", session };
	const project = projectKeyOf(item);
	const events: NewEvent[] = [];
	if (closingNote !== undefined) {
		events.push(noteEvent({ item, text: closingNote }, actor));
	}
	if (cause !== undefined && cause !== CAUSE_UNKNOWN) {
		events.push({
			project,
			actor,
			kind: "cause-recorded",
			details: { item, cause },
		});
	}
	events.push({ project, actor, kind: "item-finished", details: { item } });
	return events;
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
