import { readClaims, type SilenceRule } from "./claim-reading.ts";
import type { ClaimOfWorkItem } from "./claims.ts";
import type { RecordedEvent, WorkItemKind } from "./event.ts";
import { inWholeSeconds } from "./in-whole-seconds.ts";
import { compareTimes } from "./is-before.ts";
import { type WorkItem, workItemsIn } from "./work-items.ts";

// A work item a commit names, as it is now.
export type CommitWorkItem = {
	readonly id: string;
	readonly kind: WorkItemKind;
	readonly title: string;
};

// namesNoWorkItem is present only when workItems is empty, and session only
// when a claim covers the commit.
export type CommitWork = {
	readonly workItems: readonly CommitWorkItem[];
	readonly namesNoWorkItem?: true;
	readonly session?: number;
};

// A commit as the record has it: the ids its message names and its time.
export type NamingCommit = {
	readonly names: readonly string[];
	readonly at: Temporal.Instant;
};

// Works out from a project's events, up to a time, the work items a commit
// names and the session that made it.
export class CommitReading {
	readonly #workItems: ReadonlyMap<string, WorkItem>;
	readonly #claimsByWorkItem: ReadonlyMap<string, readonly ClaimOfWorkItem[]>;

	constructor(
		events: readonly RecordedEvent[],
		silence: SilenceRule,
		time: Temporal.Instant,
	) {
		this.#workItems = new Map(
			workItemsIn(events).map((workItem) => [workItem.id, workItem]),
		);
		this.#claimsByWorkItem = readClaims(events, silence, time).getByWorkItem();
	}

	getWorkOf(commit: NamingCommit): CommitWork {
		const workItems = this.#workItemsOf(commit);
		if (workItems.length === 0) {
			return { workItems, namesNoWorkItem: true };
		}
		const session = this.#findSessionOf(workItems, commit.at);
		return session === undefined ? { workItems } : { workItems, session };
	}

	// An id that is no work item of the project is left out.
	#workItemsOf({ names }: NamingCommit): CommitWorkItem[] {
		return names.flatMap((name) => {
			const workItem = this.#workItems.get(name);
			if (workItem === undefined) {
				return [];
			}
			const { id, kind, title } = workItem;
			return [{ id, kind, title }];
		});
	}

	// The work items are tried in their order, and each one's claims oldest
	// first.
	#findSessionOf(
		workItems: readonly CommitWorkItem[],
		at: Temporal.Instant,
	): number | undefined {
		return workItems
			.flatMap(({ id }) => this.#claimsByWorkItem.get(id) ?? [])
			.find((claim) => covers(claim, at))?.session;
	}
}

// From the second the claim began up to, and not at, the second it ended.
function covers(claim: ClaimOfWorkItem, at: Temporal.Instant): boolean {
	const began = inWholeSeconds(claim.beganAt);
	if (compareTimes(began, at) > 0) {
		return false;
	}
	return (
		claim.endedAt === undefined ||
		compareTimes(inWholeSeconds(claim.endedAt), at) > 0
	);
}
