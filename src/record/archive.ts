import type { Claims } from "./claims.ts";
import { DoneWorkItemNotArchivedError } from "./done-work-item-not-archived-error.ts";
import type { EpicNamed, Epics } from "./epics.ts";
import type { Actor, NewEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { GroupHoldsWorkNotDoneError } from "./group-holds-work-not-done-error.ts";
import type { GroupInLine } from "./group-in-line.ts";
import { HeldWorkItemNotArchivedError } from "./held-work-item-not-archived-error.ts";
import { projectKeyOf } from "./project-key-of.ts";
import type { SliceNamed, Slices } from "./slices.ts";
import { WorkItemInArchivedGroupError } from "./work-item-in-archived-group-error.ts";
import type { WorkItem, WorkItemStatus, WorkItems } from "./work-items.ts";

type ArchivingKind = "item-archived" | "item-restored";

type Shelved = "archive" | "restore" | "isArchived";

// What the archive works with.
export type ArchiveParts = {
	readonly log: EventLog;
	readonly workItems: WorkItems;
	readonly claims: Pick<Claims, "findHolder">;
	readonly slices: Pick<Slices, Shelved>;
	readonly epics: Pick<Epics, Shelved>;
};

// Puts away the work items that will not be done, and the slices and the epics
// whose work is over, and brings them back. What is archived stays in the
// record.
export class Archive {
	readonly #log: EventLog;
	readonly #workItems: WorkItems;
	readonly #claims: Pick<Claims, "findHolder">;
	readonly #slices: Pick<Slices, Shelved>;
	readonly #epics: Pick<Epics, Shelved>;

	constructor({ log, workItems, claims, slices, epics }: ArchiveParts) {
		this.#log = log;
		this.#workItems = workItems;
		this.#claims = claims;
		this.#slices = slices;
		this.#epics = epics;
	}

	// Records nothing when the work item is archived already.
	archiveWorkItem(item: string, actor: Actor): void {
		const { status } = this.#workItems.get(item);
		this.#requireMayArchive(item, status);
		if (status !== "archived") {
			this.#log.add(archivingEvent("item-archived", item, actor));
		}
	}

	// Records nothing when the work item is not archived.
	restoreWorkItem(item: string, actor: Actor): void {
		const workItem = this.#workItems.get(item);
		if (workItem.status === "archived") {
			this.#requireGroupsNotArchived(workItem);
			this.#log.add(archivingEvent("item-restored", item, actor));
		}
	}

	// Records nothing when the slice is archived already.
	archiveSlice(named: SliceNamed, actor: Actor): void {
		const group: GroupInLine = { field: "slice", number: named.slice };
		this.#requireAllDoneIn(group, named.project);
		this.#slices.archive(named, actor);
	}

	// Records nothing when the slice is not archived.
	restoreSlice(named: SliceNamed, actor: Actor): void {
		this.#slices.restore(named, actor);
	}

	// Records nothing when the epic is archived already.
	archiveEpic(named: EpicNamed, actor: Actor): void {
		const group: GroupInLine = { field: "epic", number: named.epic };
		this.#requireAllDoneIn(group, named.project);
		this.#epics.archive(named, actor);
	}

	// Records nothing when the epic is not archived.
	restoreEpic(named: EpicNamed, actor: Actor): void {
		this.#epics.restore(named, actor);
	}

	// Only work that is not done and that no session holds is archived.
	#requireMayArchive(item: string, status: WorkItemStatus): void {
		if (status === "done") {
			throw new DoneWorkItemNotArchivedError(item);
		}
		const holder = this.#claims.findHolder(item);
		if (holder !== undefined) {
			throw new HeldWorkItemNotArchivedError(item, holder);
		}
	}

	// So that an archived slice or epic never holds work that is not done. The
	// slice named first when both are archived.
	#requireGroupsNotArchived({ id, slice, epic }: WorkItem): void {
		const project = projectKeyOf(id);
		if (slice !== undefined && this.#slices.isArchived({ project, slice })) {
			throw new WorkItemInArchivedGroupError(id, {
				field: "slice",
				number: slice,
			});
		}
		if (epic !== undefined && this.#epics.isArchived({ project, epic })) {
			throw new WorkItemInArchivedGroupError(id, {
				field: "epic",
				number: epic,
			});
		}
	}

	// Names the work items not done, in the order created. A slice or an epic
	// the project does not have holds none, and the slices or the epics refuse
	// it after.
	#requireAllDoneIn(group: GroupInLine, project: string): void {
		const notDone = this.#workItems
			.getAll(project)
			.filter((workItem) => workItem[group.field] === group.number)
			.filter((workItem) => workItem.status !== "done")
			.map((workItem) => workItem.id);
		if (notDone.length > 0) {
			throw new GroupHoldsWorkNotDoneError(group, notDone);
		}
	}
}

function archivingEvent(
	kind: ArchivingKind,
	item: string,
	actor: Actor,
): NewEvent {
	return { project: projectKeyOf(item), actor, kind, details: { item } };
}
