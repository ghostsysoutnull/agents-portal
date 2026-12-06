import type { Actor, FindingNamed, NewEvent, RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { FindingAlreadyRejectedError } from "./finding-already-rejected-error.ts";
import { requireFindingFits } from "./finding-fit.ts";
import { requireForLaterFits } from "./finding-for-later-fit.ts";
import { FindingWithdrawnError } from "./finding-withdrawn-error.ts";
import { noteEvent } from "./notes.ts";
import { requireOpenOrStarted } from "./open-or-started.ts";
import { projectKeyOf } from "./project-key-of.ts";
import { UnknownFindingError } from "./unknown-finding-error.ts";
import type { WorkItems } from "./work-items.ts";

// A fault, with whom it counts against, a finding that is rejected, or a
// finding for later, with the work item it concerns. The last two count
// against nobody.
export type Finding = {
	readonly number: number;
	readonly at: Temporal.Instant;
	readonly actor: Actor;
	readonly foundBy: string;
	readonly text: string;
	readonly countsAgainst?: string;
	readonly rejected?: true;
	readonly forLater?: string;
	readonly foundByRun?: string;
	readonly countsAgainstRun?: string;
};

// Exactly one of countsAgainst, rejected: true and forLater. Rejected false is
// taken as not given.
export type NewFinding = {
	readonly item: string;
	readonly foundBy: string;
	readonly text: string;
	readonly countsAgainst?: string;
	readonly rejected?: boolean;
	readonly forLater?: string;
	readonly foundByRun?: string;
	readonly countsAgainstRun?: string;
};

// A fault is neither rejected nor for later.
export function isFault({ rejected, forLater }: Finding): boolean {
	return rejected !== true && forLater === undefined;
}

// A finding as the log tells it now. A withdrawn one keeps its number.
type FindingState = {
	readonly finding: Finding;
	readonly isWithdrawn: boolean;
};

// A finding as the log tells it now, with its work item.
export type FindingOfItem = FindingState & { readonly item: string };

export class Findings {
	readonly #log: EventLog;
	readonly #workItems: WorkItems;

	constructor(log: EventLog, workItems: WorkItems) {
		this.#log = log;
		this.#workItems = workItems;
	}

	// Answers with the finding because the caller has no other way to learn
	// its number.
	record(newFinding: NewFinding, actor: Actor): Finding {
		const { item } = newFinding;
		const workItem = this.#workItems.get(item);
		requireOpenOrStarted(workItem);
		requireFindingFits(newFinding);
		if (newFinding.forLater !== undefined) {
			requireForLaterFits(
				newFinding,
				this.#workItems.getAllWithArchived(projectKeyOf(item)),
			);
		}
		const number = this.#read(item).length + 1;
		this.#log.addAll([
			...findingEvents(newFinding, number, actor),
			...remarkNoteEvents(newFinding, workItem.title, actor),
		]);
		return this.#getNotWithdrawn({ item, number }).finding;
	}

	reject(named: FindingNamed, actor: Actor): void {
		const { finding } = this.#getNotWithdrawn(named);
		if (finding.rejected) {
			throw new FindingAlreadyRejectedError(named.item, named.number);
		}
		this.#log.add(namingEvent("finding-rejected", named, actor));
	}

	withdraw(named: FindingNamed, actor: Actor): void {
		this.#getNotWithdrawn(named);
		this.#log.add(namingEvent("finding-withdrawn", named, actor));
	}

	// Oldest first, without the withdrawn ones.
	getAll(itemId: string): readonly Finding[] {
		this.#workItems.get(itemId);
		return findingsIn(this.#log.getEvents(projectKeyOf(itemId)), itemId);
	}

	#getNotWithdrawn({ item, number }: FindingNamed): FindingState {
		const state = this.#read(item).find(
			(candidate) => candidate.finding.number === number,
		);
		if (state === undefined) {
			throw new UnknownFindingError(item, number);
		}
		if (state.isWithdrawn) {
			throw new FindingWithdrawnError(item, number);
		}
		return state;
	}

	#read(itemId: string): FindingState[] {
		this.#workItems.get(itemId);
		const events = this.#log.getEvents(projectKeyOf(itemId));
		return findingStatesIn(events, itemId);
	}
}

// A work item's findings in a project's events, oldest first, without the
// withdrawn ones.
export function findingsIn(
	events: readonly RecordedEvent[],
	itemId: string,
): Finding[] {
	return findingStatesIn(events, itemId)
		.filter((state) => !state.isWithdrawn)
		.map((state) => state.finding);
}

// The findings of every work item in a project's events, in the order
// recorded, the withdrawn ones included. One pass over the events.
export function findingsOfAllIn(
	events: readonly RecordedEvent[],
): FindingOfItem[] {
	const statesOfItem = new Map<string, FindingState[]>();
	const inOrderRecorded: FindingNamed[] = [];
	for (const event of events.filter(isFindingEvent)) {
		const { item } = event.details;
		const states = statesOfItem.get(item) ?? [];
		statesOfItem.set(item, states);
		applyEvent(states, event);
		if (event.kind === "finding-recorded") {
			inOrderRecorded.push({ item, number: states.length });
		}
	}
	return inOrderRecorded.flatMap(({ item, number }) => {
		const state = statesOfItem.get(item)?.[number - 1];
		return state === undefined ? [] : [{ item, ...state }];
	});
}

type FindingEvent = RecordedEvent & {
	readonly kind: "finding-recorded" | "finding-rejected" | "finding-withdrawn";
};

function isFindingEvent(event: RecordedEvent): event is FindingEvent {
	return (
		event.kind === "finding-recorded" ||
		event.kind === "finding-rejected" ||
		event.kind === "finding-withdrawn"
	);
}

// A finding recorded as rejected adds its rejection with it.
function findingEvents(
	newFinding: NewFinding,
	number: number,
	actor: Actor,
): NewEvent[] {
	const { rejected, ...details } = newFinding;
	const recorded: NewEvent = {
		project: projectKeyOf(details.item),
		actor,
		kind: "finding-recorded",
		details,
	};
	if (rejected !== true) {
		return [recorded];
	}
	const named = { item: details.item, number };
	return [recorded, namingEvent("finding-rejected", named, actor)];
}

// A finding for later adds a note to the work item it concerns.
function remarkNoteEvents(
	newFinding: NewFinding,
	title: string,
	actor: Actor,
): NewEvent[] {
	if (newFinding.forLater === undefined) {
		return [];
	}
	const text = noteTextOfRemark(newFinding, title);
	return [noteEvent({ item: newFinding.forLater, text }, actor)];
}

function noteTextOfRemark(
	{ item, foundBy, text }: NewFinding,
	title: string,
): string {
	return `A remark for later, found by ${foundBy} on ${item}, ${title}: ${text}`;
}

function namingEvent(
	kind: "finding-rejected" | "finding-withdrawn",
	named: FindingNamed,
	actor: Actor,
): NewEvent {
	return { project: projectKeyOf(named.item), actor, kind, details: named };
}

// Numbered from 1 in the order recorded, so a finding's number is its place.
function findingStatesIn(
	events: readonly RecordedEvent[],
	itemId: string,
): FindingState[] {
	const states: FindingState[] = [];
	for (const event of events) {
		if ("item" in event.details && event.details.item === itemId) {
			applyEvent(states, event);
		}
	}
	return states;
}

function applyEvent(states: FindingState[], event: RecordedEvent): void {
	switch (event.kind) {
		case "finding-recorded": {
			const { item: _item, ...described } = event.details;
			const number = states.length + 1;
			const finding = {
				number,
				at: event.at,
				actor: event.actor,
				...described,
			};
			states.push({ finding, isWithdrawn: false });
			return;
		}
		case "finding-rejected":
			changeState(states, event.details.number, (state) => ({
				...state,
				finding: rejected(state.finding),
			}));
			return;
		case "finding-withdrawn":
			changeState(states, event.details.number, (state) => ({
				...state,
				isWithdrawn: true,
			}));
			return;
	}
}

function changeState(
	states: FindingState[],
	number: number,
	change: (state: FindingState) => FindingState,
): void {
	const state = states[number - 1];
	if (state !== undefined) {
		states[number - 1] = change(state);
	}
}

// What it counted against, or concerned, stays in the work item's history
// only.
function rejected({
	countsAgainst: _countsAgainst,
	countsAgainstRun: _countsAgainstRun,
	forLater: _forLater,
	...kept
}: Finding): Finding {
	return { ...kept, rejected: true };
}
