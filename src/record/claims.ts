import type { ClaimReading, LapsedClaim } from "./claim-reading.ts";
import type { Actor, NewEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { FinishRules, finishingEvents } from "./finish-rules.ts";
import { NoClaimToReleaseError } from "./no-claim-to-release-error.ts";
import { noteEvent } from "./notes.ts";
import { isOpenOrStarted, requireOpenOrStarted } from "./open-or-started.ts";
import { projectKeyOf } from "./project-key-of.ts";
import type { ProjectReadings } from "./project-readings.ts";
import { requireSessionNameFits } from "./session-name-fit.ts";
import type { Sessions } from "./sessions.ts";
import { WorkItemHeldError } from "./work-item-held-error.ts";
import { WorkItemNotHeldError } from "./work-item-not-held-error.ts";
import type { DraftedCreation, NewWorkItem, WorkItems } from "./work-items.ts";

export type Claim = {
	readonly item: string;
	readonly session: number;
	readonly beganAt: Temporal.Instant;
};

// A claim as the record tells it: ended, or still held and with no end.
export type ClaimOfWorkItem = Claim & { readonly endedAt?: Temporal.Instant };

// A name given with the claim names the session that claims.
export type NewClaim = {
	readonly item: string;
	readonly session: number;
	readonly sessionName?: string;
};

export type Finish = {
	readonly item: string;
	readonly session: number;
	readonly closingNote?: string;
	// The id of the work item that caused a defect, or this word.
	readonly cause?: string;
};

// What Claims is put together from.
export type ClaimsParts = {
	readonly log: EventLog;
	readonly workItems: WorkItems;
	readonly sessions: Sessions;
	readonly readings: ProjectReadings;
};

export class Claims {
	readonly #log: EventLog;
	readonly #workItems: WorkItems;
	readonly #sessions: Sessions;
	readonly #readings: ProjectReadings;
	readonly #finishRules: FinishRules;

	constructor({ log, workItems, sessions, readings }: ClaimsParts) {
		this.#log = log;
		this.#workItems = workItems;
		this.#sessions = sessions;
		this.#readings = readings;
		this.#finishRules = new FinishRules(workItems);
	}

	// A session that claims the work item it holds adds no claim, but is named.
	begin({ item, session, sessionName }: NewClaim): void {
		requireSessionNameFits(sessionName);
		const project = projectKeyOf(item);
		const workItem = this.#workItems.get(item);
		this.#sessions.requireNotEnded(project, session);
		requireOpenOrStarted(workItem);
		const holder = this.findHolder(item);
		if (holder !== undefined && holder !== session) {
			throw this.#heldError(item, holder);
		}
		const claim = holder === undefined ? [claimEvent(item, session)] : [];
		this.#log.addAll([
			...this.#draftNaming(project, session, sessionName),
			...claim,
		]);
	}

	// Answers with the id because the caller has no other way to learn it.
	beginOnNewItem(
		newWorkItem: NewWorkItem,
		session: number,
		sessionName?: string,
	): string {
		const { id, events } = this.draftBeginOnNewItem(
			newWorkItem,
			session,
			sessionName,
		);
		this.#log.addAll(events);
		return id;
	}

	// For a caller that adds the events together with others of its own.
	draftBeginOnNewItem(
		newWorkItem: NewWorkItem,
		session: number,
		sessionName?: string,
	): DraftedCreation {
		requireSessionNameFits(sessionName);
		const { project } = newWorkItem;
		this.#sessions.requireNotEnded(project, session);
		const created = this.#workItems.draftCreation(newWorkItem, {
			kind: "session",
			session,
		});
		return {
			id: created.id,
			events: [
				...created.events,
				...this.#draftNaming(project, session, sessionName),
				claimEvent(created.id, session),
			],
		};
	}

	finish(finish: Finish): void {
		const { item, session } = finish;
		const workItem = this.#workItems.get(item);
		this.#sessions.requireNotEnded(projectKeyOf(item), session);
		this.#requireHeldBy(session, item);
		this.#finishRules.requireCauseFit(workItem, finish.cause);
		this.#log.addAll(finishEvents(finish));
	}

	// Ends the claim on the work item, whichever session holds it. The work
	// item stays started.
	release(item: string, actor: Actor): void {
		this.#workItems.get(item);
		if (this.findHolder(item) === undefined) {
			throw new NoClaimToReleaseError(item);
		}
		this.#log.add({
			project: projectKeyOf(item),
			actor,
			kind: "item-released",
			details: { item },
		});
	}

	getHeld(projectKey: string): readonly Claim[] {
		// Reading the work items is what refuses a project that does not exist.
		this.#workItems.getAll(projectKey);
		return this.#read(projectKey).getHeld();
	}

	// Oldest first, by when they began.
	getOfWorkItem(item: string): readonly ClaimOfWorkItem[] {
		this.#workItems.get(item);
		return this.#read(projectKeyOf(item)).getOfWorkItem(item);
	}

	// Oldest first, by when they began: the same rule as getOfWorkItem.
	getOfSession(
		projectKey: string,
		session: number,
	): readonly ClaimOfWorkItem[] {
		// Reading the work items is what refuses a project that does not exist.
		this.#workItems.getAll(projectKey);
		return this.#read(projectKey).getOfSession(session);
	}

	// The claims that ended because their session fell silent, for the sessions
	// that have not shown a sign of life since.
	getLapsed(projectKey: string): readonly LapsedClaim[] {
		this.#workItems.getAll(projectKey);
		return this.#read(projectKey).getLapsed();
	}

	// Free to claim: open or started, and held by no session.
	isFree(item: string): boolean {
		return (
			isOpenOrStarted(this.#workItems.get(item)) &&
			this.findHolder(item) === undefined
		);
	}

	// A session that comes back regains the work item its claim lapsed on, when
	// the work item is free and was not archived since.
	mayRegain({ session, item }: LapsedClaim): boolean {
		return (
			this.isFree(item) &&
			!this.#read(projectKeyOf(item)).isLapsedClaimForfeited(session)
		);
	}

	// The session that holds the work item, if one does. The caller has read
	// the work item, which refuses a project that does not exist.
	findHolder(item: string): number | undefined {
		return this.#read(projectKeyOf(item))
			.getHeld()
			.find((claim) => claim.item === item)?.session;
	}

	// The work item the session holds, if it holds one.
	findHeldBy(projectKey: string, session: number): string | undefined {
		return this.getHeld(projectKey).find((claim) => claim.session === session)
			?.item;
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

	#heldError(item: string, holder: number): WorkItemHeldError {
		const holderName = this.#sessions.get(projectKeyOf(item), holder).name;
		return new WorkItemHeldError(item, holder, holderName);
	}

	#draftNaming(
		projectKey: string,
		session: number,
		sessionName: string | undefined,
	): NewEvent[] {
		return sessionName === undefined
			? []
			: this.#sessions.draftNaming(projectKey, session, sessionName);
	}

	#read(projectKey: string): ClaimReading {
		return this.#readings.readClaims(projectKey, this.#log.now());
	}

	#requireHeldBy(session: number, item: string): void {
		if (this.findHolder(item) !== session) {
			throw new WorkItemNotHeldError(item, session);
		}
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
