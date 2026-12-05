import type { Actor, FindingNamed, NewEvent, RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { FindingAlreadyRejectedError } from "./finding-already-rejected-error.ts";
import { requireFindingFits } from "./finding-fit.ts";
import { FindingWithdrawnError } from "./finding-withdrawn-error.ts";
import { projectKeyOf } from "./project-key-of.ts";
import { UnknownFindingError } from "./unknown-finding-error.ts";
import { WorkItemDoneError } from "./work-item-done-error.ts";
import type { WorkItems } from "./work-items.ts";

// A fault, with whom it counts against, or a finding that is rejected, which
// counts against nobody.
export type Finding = {
	readonly number: number;
	readonly at: Temporal.Instant;
	readonly actor: Actor;
	readonly foundBy: string;
	readonly text: string;
	readonly countsAgainst?: string;
	readonly rejected?: true;
	readonly foundByRun?: string;
	readonly countsAgainstRun?: string;
};

// Exactly one of countsAgainst and rejected: true. Rejected false is taken as
// not given.
export type NewFinding = {
	readonly item: string;
	readonly foundBy: string;
	readonly text: string;
	readonly countsAgainst?: string;
	readonly rejected?: boolean;
	readonly foundByRun?: string;
	readonly countsAgainstRun?: string;
};

// A finding as the log tells it now. A withdrawn one keeps its number.
type FindingState = {
	readonly finding: Finding;
	readonly isWithdrawn: boolean;
};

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
		if (this.#workItems.get(item).status === "done") {
			throw new WorkItemDoneError(item);
		}
		requireFindingFits(newFinding);
		const number = this.#read(item).length + 1;
		this.#log.addAll(findingEvents(newFinding, number, actor));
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

// What it counted against stays in the work item's history only.
function rejected({
	countsAgainst: _countsAgainst,
	countsAgainstRun: _countsAgainstRun,
	...kept
}: Finding): Finding {
	return { ...kept, rejected: true };
}
