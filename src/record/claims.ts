import {
	type ClaimReading,
	type LapsedClaim,
	readClaims,
} from "./claim-reading.ts";
import type { Actor, NewEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { FinishRules, finishingEvents } from "./finish-rules.ts";
import { noteEvent } from "./notes.ts";
import { projectKeyOf } from "./project-key-of.ts";
import type { Sessions } from "./sessions.ts";
import { WorkItemDoneError } from "./work-item-done-error.ts";
import { WorkItemHeldError } from "./work-item-held-error.ts";
import { WorkItemNotHeldError } from "./work-item-not-held-error.ts";
import type { NewWorkItem, WorkItems } from "./work-items.ts";

export type Claim = {
	readonly item: string;
	readonly session: number;
	readonly beganAt: Temporal.Instant;
};

// A claim as the record tells it: ended, or still held and with no end.
export type ClaimOfWorkItem = Claim & { readonly endedAt?: Temporal.Instant };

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

export class Claims {
	readonly #log: EventLog;
	readonly #workItems: WorkItems;
	readonly #sessions: Sessions;
	readonly #finishRules: FinishRules;

	constructor(log: EventLog, workItems: WorkItems, sessions: Sessions) {
		this.#log = log;
		this.#workItems = workItems;
		this.#sessions = sessions;
		this.#finishRules = new FinishRules(workItems);
	}

	begin({ item, session }: NewClaim): void {
		const project = projectKeyOf(item);
		const workItem = this.#workItems.get(item);
		this.#sessions.requireNotEnded(project, session);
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
		this.#sessions.requireNotEnded(newWorkItem.project, session);
		const created = this.#workItems.draftCreation(newWorkItem, {
			kind: "session",
			session,
		});
		this.#log.addAll([...created.events, claimEvent(created.id, session)]);
		return created.id;
	}

	finish(finish: Finish): void {
		const { item, session } = finish;
		const workItem = this.#workItems.get(item);
		this.#sessions.requireNotEnded(projectKeyOf(item), session);
		this.#requireHeldBy(session, item);
		this.#finishRules.requireCauseFit(workItem, finish.cause);
		this.#log.addAll(finishEvents(finish));
	}

	getHeld(projectKey: string): readonly Claim[] {
		// Reading the work items is what refuses a project that does not exist.
		this.#workItems.getAll(projectKey);
		return this.#read(projectKey).getHeld();
	}

	// Oldest first, by when they began.
	getOfWorkItem(item: string): readonly ClaimOfWorkItem[] {
		this.#workItems.get(item);
		const reading = this.#read(projectKeyOf(item));
		const claims: ClaimOfWorkItem[] = [
			...reading.getEnded(),
			...reading.getHeld(),
		];
		return claims
			.filter((claim) => claim.item === item)
			.sort((one, other) =>
				Temporal.Instant.compare(one.beganAt, other.beganAt),
			);
	}

	// The claims that ended because their session fell silent, for the sessions
	// that have not shown a sign of life since.
	getLapsed(projectKey: string): readonly LapsedClaim[] {
		this.#workItems.getAll(projectKey);
		return this.#read(projectKey).getLapsed();
	}

	// Free to claim: not done, and held by no session.
	isFree(item: string): boolean {
		return (
			this.#workItems.get(item).status !== "done" &&
			this.#findHolder(projectKeyOf(item), item) === undefined
		);
	}

	hasClaimed(session: number, item: string): boolean {
		return this.#log
			.getEvents(projectKeyOf(item))
			.some(
				(event) =>
					event.kind === "item-claimed" &&
					event.actor.kind === "session" &&
					event.actor.session === session &&
					event.details.item === item,
			);
	}

	#read(projectKey: string): ClaimReading {
		return readClaims(
			this.#log.getEvents(projectKey),
			this.#sessions,
			this.#log.now(),
		);
	}

	#requireHeldBy(session: number, item: string): void {
		if (this.#findHolder(projectKeyOf(item), item) !== session) {
			throw new WorkItemNotHeldError(item, session);
		}
	}

	#findHolder(project: string, item: string): number | undefined {
		return this.getHeld(project).find((claim) => claim.item === item)?.session;
	}
}

export function claimEvent(item: string, session: number): NewEvent {
	return {
		project: projectKeyOf(item),
		actor: { kind: "session", session },
		kind: "item-claimed",
		details: { item },
	};
}

function finishEvents(finish: Finish): NewEvent[] {
	const { item, session, closingNote } = finish;
	const actor: Actor = { kind: "session", session };
	const note =
		closingNote === undefined
			? []
			: [noteEvent({ item, text: closingNote }, actor)];
	return [...note, ...finishingEvents(finish)];
}
