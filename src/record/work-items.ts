import {
	type Actor,
	EDITABLE_FIELDS,
	type EditableValues,
	type ItemEditedDetails,
	type ItemPlacedDetails,
	type NewEvent,
	type RecordedEvent,
	type WorkItemKind,
} from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { projectKeyOf } from "./project-key-of.ts";
import type { Projects } from "./projects.ts";
import { getSliceIn, type SliceNamed } from "./slices.ts";
import { UnknownWorkItemError } from "./unknown-work-item-error.ts";
import { valuesThatDiffer } from "./values-that-differ.ts";

export type WorkItemStatus = "open" | "started" | "done";

export type WorkItem = {
	readonly id: string;
	readonly kind: WorkItemKind;
	readonly title: string;
	readonly description: string;
	readonly status: WorkItemStatus;
	readonly cause?: string;
	// The number of the slice it is in, absent when it is in none.
	readonly slice?: number;
};

export type DoneWorkItem = WorkItem & { readonly doneAt: Temporal.Instant };

// Of the editable values, those the edit names.
export type WorkItemEdit = { readonly item: string } & Partial<EditableValues>;

export type NewWorkItem = {
	readonly project: string;
	readonly kind: WorkItemKind;
	readonly title: string;
	readonly description: string;
	readonly slice?: number;
};

// A work item and the slice of its project it is placed in.
export type Placing = {
	readonly item: string;
	readonly slice: number;
};

// The events that create one work item, in the order they are added.
export type DraftedCreation = {
	readonly id: string;
	readonly events: readonly NewEvent[];
};

const STATUS_AFTER = {
	"item-claimed": "started",
	"item-finished": "done",
} as const;

type StatusEvent = RecordedEvent & { kind: keyof typeof STATUS_AFTER };

// A work item only moves forward, so a claim after it is done leaves it done.
const STATUS_ORDER: readonly WorkItemStatus[] = ["open", "started", "done"];

export class WorkItems {
	readonly #log: EventLog;
	readonly #projects: Projects;

	constructor(log: EventLog, projects: Projects) {
		this.#log = log;
		this.#projects = projects;
	}

	// Answers with the id because the caller has no other way to learn it.
	create(workItem: NewWorkItem, actor: Actor): string {
		const { id, events } = this.draftCreation(workItem, actor);
		this.#log.addAll(events);
		return id;
	}

	// For a caller that adds the events together with others, so that the rule
	// for a new item's id stays here. A work item created in a slice is placed
	// in it by an event of its own.
	draftCreation(workItem: NewWorkItem, actor: Actor): DraftedCreation {
		const { project, slice, ...described } = workItem;
		const item = `${project}-${this.getAll(project).length + 1}`;
		const created: NewEvent = {
			project,
			actor,
			kind: "item-created",
			details: { item, ...described },
		};
		if (slice === undefined) {
			return { id: item, events: [created] };
		}
		this.#requireSlice({ project, slice });
		return { id: item, events: [created, placedEvent({ item, slice }, actor)] };
	}

	// Records nothing when the work item is in that slice already.
	place(placing: Placing, actor: Actor): void {
		const workItem = this.get(placing.item);
		this.#requireSlice({
			project: projectKeyOf(workItem.id),
			slice: placing.slice,
		});
		if (workItem.slice !== placing.slice) {
			this.#log.add(placedEvent({ ...placing, from: workItem.slice }, actor));
		}
	}

	// Records nothing when the work item is in no slice.
	takeOutOfSlice(item: string, actor: Actor): void {
		const from = this.get(item).slice;
		if (from !== undefined) {
			this.#log.add(placedEvent({ item, from }, actor));
		}
	}

	// Records only the values that differ from the ones the work item has, and
	// nothing when none does.
	edit(edit: WorkItemEdit, actor: Actor): void {
		const { item, ...values } = edit;
		const differing = valuesThatDiffer(EDITABLE_FIELDS, this.get(item), values);
		if (Object.keys(differing).length > 0) {
			this.#log.add({
				project: projectKeyOf(item),
				actor,
				kind: "item-edited",
				details: { item, ...differing },
			});
		}
	}

	// Refuses a slice the project does not have.
	#requireSlice(named: SliceNamed): void {
		getSliceIn(this.#log.getEvents(named.project), named);
	}

	getAll(projectKey: string): readonly WorkItem[] {
		this.#projects.get(projectKey);
		return workItemsIn(this.#log.getEvents(projectKey));
	}

	get(id: string): WorkItem {
		const workItem = workItemsIn(this.#log.getEvents(projectKeyOf(id))).find(
			(candidate) => candidate.id === id,
		);
		if (!workItem) {
			throw new UnknownWorkItemError(id);
		}
		return workItem;
	}

	// Newest first: in the reverse of the order the log recorded them done, so
	// those done at one moment are in the reverse of the order they were done.
	getLastDone(projectKey: string, limit: number): readonly DoneWorkItem[] {
		this.#projects.get(projectKey);
		const events = this.#log.getEvents(projectKey);
		const workItems = new Map(
			workItemsIn(events).map((workItem) => [workItem.id, workItem]),
		);
		return events
			.flatMap((event) => doneBy(event, workItems))
			.reverse()
			.slice(0, limit);
	}

	// The events that name the work item, as the item or as a defect's cause.
	getHistory(id: string): readonly RecordedEvent[] {
		this.get(id);
		return this.#log
			.getEvents(projectKeyOf(id))
			.filter((event) => namesWorkItem(event, id));
	}

	// The defects whose cause is the work item now.
	getCausedBy(id: string): readonly WorkItem[] {
		this.get(id);
		return this.getAll(projectKeyOf(id)).filter(
			(workItem) => workItem.cause === id,
		);
	}
}

// The work item the event marked done, as it is now.
function doneBy(
	event: RecordedEvent,
	workItems: ReadonlyMap<string, WorkItem>,
): DoneWorkItem[] {
	if (event.kind !== "item-finished") {
		return [];
	}
	const workItem = workItems.get(event.details.item);
	return workItem === undefined ? [] : [{ ...workItem, doneAt: event.at }];
}

// No event holds an absent value as a field.
function placedEvent(
	{ item, slice, from }: ItemPlacedDetails,
	actor: Actor,
): NewEvent {
	return {
		project: projectKeyOf(item),
		actor,
		kind: "item-placed",
		details: {
			item,
			...(slice === undefined ? {} : { slice }),
			...(from === undefined ? {} : { from }),
		},
	};
}

function namesWorkItem(event: RecordedEvent, id: string): boolean {
	const { details } = event;
	return (
		("item" in details && details.item === id) ||
		("cause" in details && details.cause === id)
	);
}

// In the order they were created.
export function workItemsIn(events: readonly RecordedEvent[]): WorkItem[] {
	const workItems = new Map<string, WorkItem>();
	for (const event of events) {
		applyEvent(workItems, event);
	}
	return [...workItems.values()];
}

// The cause a defect has now, as the events tell it.
export function findCauseIn(
	events: readonly RecordedEvent[],
	defect: string,
): string | undefined {
	return workItemsIn(events).find((workItem) => workItem.id === defect)?.cause;
}

function applyEvent(
	workItems: Map<string, WorkItem>,
	event: RecordedEvent,
): void {
	if (event.kind === "item-created") {
		const { item, ...described } = event.details;
		workItems.set(item, { id: item, ...described, status: "open" });
	} else if (event.kind === "item-edited") {
		applyEdit(workItems, event.details);
	} else if (event.kind === "item-placed") {
		applyPlacing(workItems, event.details);
	} else if (event.kind === "cause-recorded") {
		recordCause(workItems, event.details);
	} else if (changesStatus(event)) {
		advanceStatus(workItems, event);
	}
}

// Only a defect has a cause, so an edit that changes the kind clears it, for
// good. The event holds the kind only when it changed.
function applyEdit(
	workItems: Map<string, WorkItem>,
	{ item, ...values }: ItemEditedDetails,
): void {
	const workItem = workItems.get(item);
	if (workItem) {
		const { cause: _cause, ...withoutCause } = workItem;
		const kept = values.kind === undefined ? workItem : withoutCause;
		workItems.set(item, { ...kept, ...values });
	}
}

function applyPlacing(
	workItems: Map<string, WorkItem>,
	{ item, slice }: ItemPlacedDetails,
): void {
	const workItem = workItems.get(item);
	if (workItem) {
		const { slice: _slice, ...outOfSlice } = workItem;
		workItems.set(
			item,
			slice === undefined ? outOfSlice : { ...workItem, slice },
		);
	}
}

function recordCause(
	workItems: Map<string, WorkItem>,
	{ item, cause }: { readonly item: string; readonly cause: string },
): void {
	const workItem = workItems.get(item);
	if (workItem) {
		workItems.set(item, { ...workItem, cause });
	}
}

function changesStatus(event: RecordedEvent): event is StatusEvent {
	return event.kind in STATUS_AFTER;
}

function advanceStatus(
	workItems: Map<string, WorkItem>,
	event: StatusEvent,
): void {
	const workItem = workItems.get(event.details.item);
	if (workItem) {
		const status = laterOf(workItem.status, STATUS_AFTER[event.kind]);
		workItems.set(workItem.id, { ...workItem, status });
	}
}

function laterOf(
	first: WorkItemStatus,
	second: WorkItemStatus,
): WorkItemStatus {
	const isSecondLater =
		STATUS_ORDER.indexOf(second) > STATUS_ORDER.indexOf(first);
	return isSecondLater ? second : first;
}
