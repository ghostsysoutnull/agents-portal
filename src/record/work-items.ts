import { EPIC_KIND } from "./epics.ts";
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
import { isBefore } from "./is-before.ts";
import {
	isFirstOf,
	requireOpenWorkItemsOnce,
	workItemOrderIn,
} from "./open-work-order.ts";
import { projectKeyOf } from "./project-key-of.ts";
import type { Projects } from "./projects.ts";
import { SLICE_KIND } from "./slices.ts";
import { getTitledThingIn, type TitledKind } from "./titled-things.ts";
import { UnknownWorkItemError } from "./unknown-work-item-error.ts";
import { valuesThatDiffer } from "./values-that-differ.ts";

// The statuses a work item moves through, in order. An archived work item
// keeps the one it had, and has it again when it is brought back.
export type ProgressStatus = "open" | "started" | "done";

export type WorkItemStatus = ProgressStatus | "archived";

export type WorkItem = {
	readonly id: string;
	readonly kind: WorkItemKind;
	readonly title: string;
	readonly description: string;
	readonly status: WorkItemStatus;
	readonly cause?: string;
	// The number of the slice it is in, absent when it is in none.
	readonly slice?: number;
	// The number of the epic it is in, absent when it is in none.
	readonly epic?: number;
};

// A kind, a status or both that a list or a search keeps work items of. With
// neither, every work item that is not archived is kept: the archived are kept
// only when their status is asked for.
export type WorkItemNarrowing = {
	readonly kind?: WorkItemKind;
	readonly status?: WorkItemStatus;
};

// The work items of a project that a list keeps.
export type ProjectNarrowing = { readonly project: string } & WorkItemNarrowing;

export function isNarrowedTo(
	{ kind, status }: WorkItem,
	narrowing: WorkItemNarrowing,
): boolean {
	const isStatusKept =
		narrowing.status === undefined
			? status !== "archived"
			: narrowing.status === status;
	return (
		(narrowing.kind === undefined || narrowing.kind === kind) && isStatusKept
	);
}

export type DoneWorkItem = WorkItem & { readonly doneAt: Temporal.Instant };

// Of the editable values, those the edit names.
export type WorkItemEdit = { readonly item: string } & Partial<EditableValues>;

export type NewWorkItem = {
	readonly project: string;
	readonly kind: WorkItemKind;
	readonly title: string;
	readonly description: string;
	readonly slice?: number;
	readonly epic?: number;
};

// A work item and the slice of its project it is placed in.
export type Placing = {
	readonly item: string;
	readonly slice: number;
};

// A work item and the epic of its project it is placed in.
export type EpicPlacing = {
	readonly item: string;
	readonly epic: number;
};

// The ids of the open work items of a project that go first, in the order
// wanted.
export type OpenWorkOrder = {
	readonly project: string;
	readonly items: readonly string[];
};

// One way a work item is grouped, by its slice or by its epic: the field of
// the work item that holds it, and the kind of thing it is in.
type Grouping = {
	readonly field: "slice" | "epic";
	readonly kind: TitledKind;
};

const BY_SLICE: Grouping = { field: "slice", kind: SLICE_KIND };
const BY_EPIC: Grouping = { field: "epic", kind: EPIC_KIND };
const GROUPINGS: readonly Grouping[] = [BY_SLICE, BY_EPIC];

// A work item placed by one grouping in the thing of that number, or taken out
// of the one it is in when the number is absent.
type GroupPlacing = {
	readonly grouping: Grouping;
	readonly item: string;
	readonly into?: number;
	readonly from?: number;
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
	// for a new item's id stays here. A work item created in a slice or an epic
	// is placed in it by an event of its own, and the slice is looked for first.
	// The archived are counted, so that no number is used twice.
	draftCreation(workItem: NewWorkItem, actor: Actor): DraftedCreation {
		const { project, slice, epic, ...described } = workItem;
		const everCreated = workItemsIn(this.#getEventsOf(project)).length;
		const item = `${project}-${everCreated + 1}`;
		const created: NewEvent = {
			project,
			actor,
			kind: "item-created",
			details: { item, ...described },
		};
		const placings: GroupPlacing[] = [
			{ grouping: BY_SLICE, item, into: slice },
			{ grouping: BY_EPIC, item, into: epic },
		];
		const placed = placings
			.filter((placing) => placing.into !== undefined)
			.map((placing) => this.#draftPlacing(placing, actor));
		return { id: item, events: [created, ...placed] };
	}

	// Records nothing when the work item is in that slice already.
	place({ item, slice }: Placing, actor: Actor): void {
		this.#place({ grouping: BY_SLICE, item, into: slice }, actor);
	}

	// Records nothing when the work item is in no slice.
	takeOutOfSlice(item: string, actor: Actor): void {
		this.#place({ grouping: BY_SLICE, item }, actor);
	}

	// Records nothing when the work item is in that epic already.
	placeInEpic({ item, epic }: EpicPlacing, actor: Actor): void {
		this.#place({ grouping: BY_EPIC, item, into: epic }, actor);
	}

	// Records nothing when the work item is in no epic.
	takeOutOfEpic(item: string, actor: Actor): void {
		this.#place({ grouping: BY_EPIC, item }, actor);
	}

	// Records nothing when the work item is where the placing puts it.
	#place(placing: GroupPlacing, actor: Actor): void {
		const from = this.get(placing.item)[placing.grouping.field];
		this.#requirePlacedIn(placing);
		if (from !== placing.into) {
			this.#log.add(placedEvent({ ...placing, from }, actor));
		}
	}

	#draftPlacing(placing: GroupPlacing, actor: Actor): NewEvent {
		this.#requirePlacedIn(placing);
		return placedEvent(placing, actor);
	}

	// Refuses a slice or an epic the work item's project does not have.
	#requirePlacedIn({ grouping, item, into }: GroupPlacing): void {
		if (into !== undefined) {
			const project = projectKeyOf(item);
			getTitledThingIn(this.#log.getEvents(project), {
				named: { project, number: into },
				kind: grouping.kind,
			});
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

	// Records nothing when the work items named are already the first of the
	// open work, in the order given.
	setOrder({ project, items }: OpenWorkOrder, actor: Actor): void {
		const events = this.#getEventsOf(project);
		const all = idsOf(workItemsIn(events));
		const open = idsOf(openWorkIn(events));
		requireOpenWorkItemsOnce({ all: new Set(all), open: new Set(open) }, items);
		if (!isFirstOf(open, items)) {
			this.#log.add({ project, actor, kind: "order-set", details: { items } });
		}
	}

	// In the order created, without the archived.
	getAll(projectKey: string): readonly WorkItem[] {
		return this.getNarrowed({ project: projectKey });
	}

	// In the order created, the archived included.
	getAllWithArchived(projectKey: string): readonly WorkItem[] {
		return workItemsIn(this.#getEventsOf(projectKey));
	}

	// In the order created.
	getArchived(projectKey: string): readonly WorkItem[] {
		return this.getNarrowed({ project: projectKey, status: "archived" });
	}

	// In the order created.
	getNarrowed({
		project,
		...narrowing
	}: ProjectNarrowing): readonly WorkItem[] {
		return workItemsIn(this.#getEventsOf(project)).filter((workItem) =>
			isNarrowedTo(workItem, narrowing),
		);
	}

	// In the order of the open work.
	getOpen(projectKey: string): readonly WorkItem[] {
		return openWorkIn(this.#getEventsOf(projectKey));
	}

	// Refuses a project that does not exist.
	#getEventsOf(projectKey: string): readonly RecordedEvent[] {
		this.#projects.get(projectKey);
		return this.#log.getEvents(projectKey);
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
		return this.#getDone(projectKey).slice(0, limit);
	}

	// Newest first, as getLastDone orders them. Today begins at the first moment
	// of the day that holds the clock's time, in the clock's time zone.
	getDoneToday(projectKey: string): readonly DoneWorkItem[] {
		const startOfToday = this.#log
			.now()
			.toZonedDateTimeISO(this.#log.timeZone())
			.startOfDay()
			.toInstant();
		return this.#getDone(projectKey).filter(
			({ doneAt }) => !isBefore(doneAt, startOfToday),
		);
	}

	// Newest first.
	#getDone(projectKey: string): DoneWorkItem[] {
		const events = this.#getEventsOf(projectKey);
		const workItems = new Map(
			workItemsIn(events).map((workItem) => [workItem.id, workItem]),
		);
		return events.flatMap((event) => doneBy(event, workItems)).reverse();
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

function placedEvent(
	{ grouping, item, into, from }: GroupPlacing,
	actor: Actor,
): NewEvent {
	const placed = grouping.kind.placedEvent({ item, into, from });
	return { project: projectKeyOf(item), actor, ...placed };
}

function namesWorkItem(event: RecordedEvent, id: string): boolean {
	const { details } = event;
	return (
		("item" in details && details.item === id) ||
		("cause" in details && details.cause === id)
	);
}

// In the order they were created, the archived included.
export function workItemsIn(events: readonly RecordedEvent[]): WorkItem[] {
	const workItems = new Map<string, WorkItem>();
	const archived = new Set<string>();
	for (const event of events) {
		applyEvent(workItems, event);
		applyArchiving(archived, event);
	}
	return [...workItems.values()].map((workItem) =>
		archived.has(workItem.id) ? { ...workItem, status: "archived" } : workItem,
	);
}

// Keeps the ids of the archived work items as the event leaves them.
function applyArchiving(archived: Set<string>, event: RecordedEvent): void {
	if (event.kind === "item-archived") {
		archived.add(event.details.item);
	} else if (event.kind === "item-restored") {
		archived.delete(event.details.item);
	}
}

// The open work items of the events, in the order of the open work.
function openWorkIn(events: readonly RecordedEvent[]): WorkItem[] {
	const byId = new Map(
		workItemsIn(events).map((workItem) => [workItem.id, workItem]),
	);
	return workItemOrderIn(events)
		.flatMap((id) => byId.get(id) ?? [])
		.filter((workItem) => workItem.status === "open");
}

function idsOf(workItems: readonly WorkItem[]): string[] {
	return workItems.map((workItem) => workItem.id);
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
	} else {
		applyPlacings(workItems, event);
	}
}

// Nothing for an event that is no placing.
function applyPlacings(
	workItems: Map<string, WorkItem>,
	event: RecordedEvent,
): void {
	for (const grouping of GROUPINGS) {
		const placing = grouping.kind.readPlacing(event);
		if (placing) {
			applyPlacing(workItems, { grouping, ...placing });
		}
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
	{ grouping: { field }, item, into }: GroupPlacing,
): void {
	const workItem = workItems.get(item);
	if (workItem) {
		const { [field]: _left, ...takenOut } = workItem;
		workItems.set(
			item,
			into === undefined ? takenOut : { ...workItem, [field]: into },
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
