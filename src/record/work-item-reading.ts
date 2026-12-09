import type { ItemEditedDetails, RecordedEvent } from "./event.ts";
import { GROUPINGS, type GroupPlacing } from "./groupings.ts";
import type { WorkItem, WorkItemStatus } from "./work-items.ts";

const STATUS_AFTER = {
	"item-claimed": "started",
	"item-finished": "done",
} as const;

type StatusEvent = RecordedEvent & { kind: keyof typeof STATUS_AFTER };

// A work item only moves forward, so a claim after it is done leaves it done.
const STATUS_ORDER: readonly WorkItemStatus[] = ["open", "started", "done"];

// Works the work items out from the events of a project, read oldest first.
// What it hands out is not changed by an event it takes in later.
export class WorkItemReading {
	readonly #workItems = new Map<string, WorkItem>();
	readonly #archived = new Set<string>();
	#all: readonly WorkItem[] | undefined;
	#byId: ReadonlyMap<string, WorkItem> | undefined;

	apply(event: RecordedEvent): void {
		applyEvent(this.#workItems, event);
		applyArchiving(this.#archived, event);
		this.#all = undefined;
		this.#byId = undefined;
	}

	// In the order they were created, the archived included.
	getAll(): readonly WorkItem[] {
		this.#all ??= Object.freeze(
			[...this.#workItems.values()].map((workItem) =>
				this.#archived.has(workItem.id)
					? { ...workItem, status: "archived" as const }
					: workItem,
			),
		);
		return this.#all;
	}

	find(id: string): WorkItem | undefined {
		this.#byId ??= new Map(
			this.getAll().map((workItem) => [workItem.id, workItem]),
		);
		return this.#byId.get(id);
	}
}

// Keeps the ids of the archived work items as the event leaves them.
function applyArchiving(archived: Set<string>, event: RecordedEvent): void {
	if (event.kind === "item-archived") {
		archived.add(event.details.item);
	} else if (event.kind === "item-restored") {
		archived.delete(event.details.item);
	}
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
		const placing = grouping.recording.readPlacing(event);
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
