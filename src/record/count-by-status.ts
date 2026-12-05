import type { WorkItem, WorkItemStatus } from "./work-items.ts";

// The numbers of work items of each status.
export type StatusCounts = Readonly<Record<WorkItemStatus, number>>;

export function countByStatus(workItems: readonly WorkItem[]): StatusCounts {
	const counts: Record<WorkItemStatus, number> = {
		open: 0,
		started: 0,
		done: 0,
	};
	for (const { status } of workItems) {
		counts[status] += 1;
	}
	return counts;
}
