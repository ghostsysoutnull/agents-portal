import { WORK_ITEM_KINDS, type WorkItemKind } from "./event.ts";
import {
	chooseModelAndEffort,
	isMixed,
	type ModelAndEffort,
} from "./model-choice.ts";
import type { Run, UsageEntry } from "./runs.ts";
import { workItemTimeOf } from "./times.ts";
import { addedSpend, type Spend, spendOf } from "./usage-totals.ts";
import type { WorkItem } from "./work-items.ts";
import type { WorkReading } from "./work-reading.ts";

// The work items done of one kind, model and effort, with all that was spent
// on them, sub-agents included, and their time added up.
export type WorkItemRow = ModelAndEffort &
	Spend & {
		readonly kind: WorkItemKind;
		readonly itemsDone: number;
		readonly mixedItems: number;
		readonly workingMs: number;
		readonly waitingMs: number;
		readonly elapsedMs: number;
		readonly defectsCaused: number;
	};

// The rows of the work items that are done, ordered by kind, and within a
// kind as their first work item was created. All the work items are needed
// for the defects they caused.
export function rowsOf(
	work: WorkReading,
	workItems: readonly WorkItem[],
	done: ReadonlySet<string>,
): readonly WorkItemRow[] {
	const causes = workItems.flatMap(({ cause }) =>
		cause === undefined ? [] : [cause],
	);
	const rows = new Map<string, WorkItemRow>();
	for (const workItem of workItems) {
		if (done.has(workItem.id)) {
			const row = rowOfWorkItem(work, workItem, causes);
			const key = JSON.stringify([row.kind, row.model, row.effort]);
			const sameRow = rows.get(key);
			rows.set(key, sameRow === undefined ? row : addedUp(sameRow, row));
		}
	}
	return [...rows.values()].sort(
		(one, other) =>
			WORK_ITEM_KINDS.indexOf(one.kind) - WORK_ITEM_KINDS.indexOf(other.kind),
	);
}

// Only the main runs' usage chooses the model and effort.
function rowOfWorkItem(
	work: WorkReading,
	{ id: item, kind }: WorkItem,
	causes: readonly string[],
): WorkItemRow {
	const usage = usageOn(work.runs, item);
	const mainUsage = usageOn(
		work.runs.filter((run) => run.subAgentId === undefined),
		item,
	);
	const { workingMs, waitingMs, elapsedMs = 0 } = workItemTimeOf(work, item);
	return {
		kind,
		...chooseModelAndEffort(mainUsage),
		itemsDone: 1,
		mixedItems: isMixed(mainUsage) ? 1 : 0,
		...spendOf(usage),
		workingMs,
		waitingMs,
		elapsedMs,
		defectsCaused: causes.filter((cause) => cause === item).length,
	};
}

function usageOn(runs: readonly Run[], item: string): UsageEntry[] {
	return runs.flatMap((run) =>
		run.usage.filter((entry) => entry.item === item),
	);
}

function addedUp(row: WorkItemRow, other: WorkItemRow): WorkItemRow {
	return {
		...row,
		itemsDone: row.itemsDone + other.itemsDone,
		mixedItems: row.mixedItems + other.mixedItems,
		...addedSpend(row, other),
		workingMs: row.workingMs + other.workingMs,
		waitingMs: row.waitingMs + other.waitingMs,
		elapsedMs: row.elapsedMs + other.elapsedMs,
		defectsCaused: row.defectsCaused + other.defectsCaused,
	};
}
