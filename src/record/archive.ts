import type { Claims } from "./claims.ts";
import { DoneWorkItemNotArchivedError } from "./done-work-item-not-archived-error.ts";
import type { Actor, NewEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { HeldWorkItemNotArchivedError } from "./held-work-item-not-archived-error.ts";
import { projectKeyOf } from "./project-key-of.ts";
import type { WorkItemStatus, WorkItems } from "./work-items.ts";

type ArchivingKind = "item-archived" | "item-restored";

// Puts away the work items that will not be done, and brings them back. An
// archived work item stays in the record.
export class Archive {
	readonly #log: EventLog;
	readonly #workItems: WorkItems;
	readonly #claims: Pick<Claims, "findHolder">;

	constructor(
		log: EventLog,
		workItems: WorkItems,
		claims: Pick<Claims, "findHolder">,
	) {
		this.#log = log;
		this.#workItems = workItems;
		this.#claims = claims;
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
		if (this.#workItems.get(item).status === "archived") {
			this.#log.add(archivingEvent("item-restored", item, actor));
		}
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
}

function archivingEvent(
	kind: ArchivingKind,
	item: string,
	actor: Actor,
): NewEvent {
	return { project: projectKeyOf(item), actor, kind, details: { item } };
}
