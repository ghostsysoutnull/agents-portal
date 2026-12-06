import { WorkItemArchivedError } from "./work-item-archived-error.ts";
import { WorkItemDoneError } from "./work-item-done-error.ts";
import type { WorkItem, WorkItemStatus } from "./work-items.ts";

// Work on a work item, such as a claim or a finding, is taken only while it is
// open or started. Each other status has its own refusal.
const REFUSALS: Partial<Record<WorkItemStatus, (item: string) => Error>> = {
	done: (item) => new WorkItemDoneError(item),
	archived: (item) => new WorkItemArchivedError(item),
};

export function isOpenOrStarted({ status }: WorkItem): boolean {
	return REFUSALS[status] === undefined;
}

export function requireOpenOrStarted({ id, status }: WorkItem): void {
	const refusal = REFUSALS[status];
	if (refusal !== undefined) {
		throw refusal(id);
	}
}
