import type { ProgressStatus, WorkItem } from "./work-items.ts";

// The numbers of work items that are open, started and done.
export type StatusCounts = Readonly<Record<ProgressStatus, number>>;

// The archived work items are not counted.
export function countByStatus(workItems: readonly WorkItem[]): StatusCounts {
	const counts: Record<ProgressStatus, number> = {
		open: 0,
		started: 0,
		done: 0,
	};
	for (const { status } of workItems) {
		if (status !== "archived") {
			counts[status] += 1;
		}
	}
	return counts;
}
