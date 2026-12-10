import type { Claims } from "./claims.ts";
import type { Actor, NewEvent, RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import {
	type Finishing,
	FinishRules,
	finishingEvents,
} from "./finish-rules.ts";
import { findHandoffStart } from "./handoff-start-reading.ts";
import { noteEvent } from "./notes.ts";
import { projectKeyOf } from "./project-key-of.ts";
import { SectionTooLongError } from "./section-too-long-error.ts";
import type { Sessions } from "./sessions.ts";
import type { SignOfLife } from "./signs-of-life.ts";
import { UnknownWorkItemError } from "./unknown-work-item-error.ts";
import { WorkItemArchivedError } from "./work-item-archived-error.ts";
import { WorkItemHeldError } from "./work-item-held-error.ts";
import { WorkItemNeverClaimedError } from "./work-item-never-claimed-error.ts";
import type { WorkItem, WorkItems } from "./work-items.ts";

const SECTION_LIMIT = 1000;

export type Handoff = {
	readonly session: number;
	readonly done: string;
	readonly left: string;
	readonly learned: string;
	readonly at: Temporal.Instant;
};

export type ItemDone = {
	readonly item: string;
	// The id of the work item that caused a defect, or the word "unknown".
	readonly cause?: string;
};

export type ItemLeft = {
	readonly item: string;
	readonly text: string;
};

export type NewHandoff = {
	readonly project: string;
	readonly session: number;
	readonly done: string;
	readonly left: string;
	readonly learned: string;
	readonly itemsDone: readonly ItemDone[];
	readonly itemsLeft: readonly ItemLeft[];
};

export type HandoffCollaborators = {
	readonly log: EventLog;
	readonly workItems: WorkItems;
	readonly sessions: Sessions;
	readonly claims: Claims;
};

export class Handoffs {
	readonly #log: EventLog;
	readonly #workItems: WorkItems;
	readonly #sessions: Sessions;
	readonly #claims: Claims;
	readonly #finishRules: FinishRules;

	constructor({ log, workItems, sessions, claims }: HandoffCollaborators) {
		this.#log = log;
		this.#workItems = workItems;
		this.#sessions = sessions;
		this.#claims = claims;
		this.#finishRules = new FinishRules(workItems);
	}

	// Answers the time of the handoff that stands, the one started before when
	// there is one, which a second start leaves as it is.
	start({ project, session }: SignOfLife): Temporal.Instant {
		this.#sessions.requireNotEnded(project, session);
		const standing = this.#findStartOf(project, session);
		if (standing !== undefined) {
			return standing;
		}
		this.#log.add(handoffStartedEvent(project, session));
		return this.#timeOfLastEvent(project);
	}

	#findStartOf(project: string, session: number): Temporal.Instant | undefined {
		const events = this.#log.getEvents(project);
		return findHandoffStart(events, this.#sessions, session);
	}

	// The log gives an event its time as it is added.
	#timeOfLastEvent(project: string): Temporal.Instant {
		const last = this.#log.getEvents(project).at(-1);
		if (last === undefined) {
			throw new Error(`The project ${project} has no event.`);
		}
		return last.at;
	}

	record(handoff: NewHandoff): void {
		const { project, session } = handoff;
		this.#sessions.requireNotEnded(project, session);
		requireSectionsFit(handoff);
		const finishings = this.#checkedFinishings(handoff);
		const notes = this.#checkedNotes(handoff);
		const actor: Actor = { kind: "session", session };
		this.#log.addAll([
			...finishings.flatMap(finishingEvents),
			...notes.map((note) => noteEvent(note, actor)),
			handoffEvent(handoff),
		]);
	}

	// Newest first.
	getAll(projectKey: string): readonly Handoff[] {
		// Reading the work items is what refuses a project that does not exist.
		this.#workItems.getAll(projectKey);
		return handoffsIn(this.#log.getEvents(projectKey)).reverse();
	}

	// A work item named again, or done already, is left out: it adds no event.
	#checkedFinishings(handoff: NewHandoff): Finishing[] {
		const { session } = handoff;
		const finishings: Finishing[] = [];
		for (const { item, cause } of handoff.itemsDone) {
			const workItem = this.#getInProject(handoff.project, item);
			if (workItem.status === "archived") {
				throw new WorkItemArchivedError(item);
			}
			const isNamedAlready = finishings.some((named) => named.item === item);
			if (workItem.status !== "done" && !isNamedAlready) {
				this.#requireMayMarkDone(handoff, item);
				this.#finishRules.requireCauseFit(workItem, cause);
				finishings.push({ item, session, cause });
			}
		}
		return finishings;
	}

	#checkedNotes(handoff: NewHandoff): ItemLeft[] {
		for (const { item } of handoff.itemsLeft) {
			this.#getInProject(handoff.project, item);
		}
		return [...handoff.itemsLeft];
	}

	#getInProject(project: string, item: string): WorkItem {
		if (projectKeyOf(item) !== project) {
			throw new UnknownWorkItemError(item);
		}
		return this.#workItems.get(item);
	}

	#requireMayMarkDone({ session }: NewHandoff, item: string): void {
		const holder = this.#claims.findHolder(item);
		if (holder !== undefined && holder !== session) {
			throw new WorkItemHeldError(item, holder);
		}
		if (!this.#claims.hasClaimed(session, item)) {
			throw new WorkItemNeverClaimedError(item, session);
		}
	}
}

function requireSectionsFit({ done, left, learned }: NewHandoff): void {
	for (const [section, text] of Object.entries({ done, left, learned })) {
		if (text.length > SECTION_LIMIT) {
			throw new SectionTooLongError(section, text.length, SECTION_LIMIT);
		}
	}
}

function handoffStartedEvent(project: string, session: number): NewEvent {
	return {
		project,
		actor: { kind: "session", session },
		kind: "handoff-started",
		details: {},
	};
}

function handoffEvent({
	project,
	session,
	done,
	left,
	learned,
}: NewHandoff): NewEvent {
	return {
		project,
		actor: { kind: "session", session },
		kind: "handoff-recorded",
		details: { done, left, learned },
	};
}

// Oldest first, as the events are.
export function handoffsIn(events: readonly RecordedEvent[]): Handoff[] {
	return events.flatMap((event) =>
		event.kind === "handoff-recorded" && event.actor.kind === "session"
			? [{ session: event.actor.session, ...event.details, at: event.at }]
			: [],
	);
}
