import {
	type Actor,
	EDITABLE_FIELDS,
	type EditableValues,
	type ItemEditedDetails,
	type NewEvent,
	type RecordedEvent,
	type WorkItemKind,
} from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { projectKeyOf } from "./project-key-of.ts";
import type { Projects } from "./projects.ts";
import { UnknownWorkItemError } from "./unknown-work-item-error.ts";

export type WorkItemStatus = "open" | "started" | "done";

export type WorkItem = {
	readonly id: string;
	readonly kind: WorkItemKind;
	readonly title: string;
	readonly description: string;
	readonly status: WorkItemStatus;
	readonly cause?: string;
};

export type DoneWorkItem = WorkItem & { readonly doneAt: Temporal.Instant };

// Of the editable values, those the edit names.
export type WorkItemEdit = { readonly item: string } & Partial<EditableValues>;

export type NewWorkItem = {
	readonly project: string;
	readonly kind: WorkItemKind;
	readonly title: string;
	readonly description: string;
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
		const { id, event } = this.draftCreation(workItem, actor);
		this.#log.add(event);
		return id;
	}

	// For a caller that adds the event together with others, so that the rule
	// for a new item's id stays here.
	draftCreation(
		workItem: NewWorkItem,
		actor: Actor,
	): { readonly id: string; readonly event: NewEvent } {
		const { project, ...described } = workItem;
		const item = `${project}-${this.getAll(project).length + 1}`;
		const event: NewEvent = {
			project,
			actor,
			kind: "item-created",
			details: { item, ...described },
		};
		return { id: item, event };
	}

	// Records only the values that differ from the ones the work item has, and
	// nothing when none does.
	edit(edit: WorkItemEdit, actor: Actor): void {
		const { item, ...values } = edit;
		const differing = valuesThatDiffer(this.get(item), values);
		if (Object.keys(differing).length > 0) {
			this.#log.add({
				project: projectKeyOf(item),
				actor,
				kind: "item-edited",
				details: { item, ...differing },
			});
		}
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

function valuesThatDiffer(
	workItem: WorkItem,
	values: Partial<EditableValues>,
): Partial<EditableValues> {
	const differing = EDITABLE_FIELDS.filter(
		(field) => values[field] !== undefined && values[field] !== workItem[field],
	);
	return Object.fromEntries(
		differing.map((field) => [field, values[field]]),
	) as Partial<EditableValues>;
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
