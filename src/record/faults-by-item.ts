import { compareText } from "./compare-text.ts";
import type { RecordedEvent } from "./event.ts";
import type { FindingAndModels } from "./finding-models.ts";
import { countsAgainstNameOf, faultsIn, isRejected } from "./finding-totals.ts";
import { isFault } from "./findings.ts";
import { isBefore } from "./is-before.ts";
import type { WorkItem, WorkItemStatus } from "./work-items.ts";

// The faults and the rejected findings of one work item in a period, with the
// faults counted for each name they count against.
export type FaultsByItemRow = {
	readonly id: string;
	readonly title: string;
	readonly status: WorkItemStatus;
	readonly doneAt?: Temporal.Instant;
	readonly faults: readonly {
		readonly name: string;
		readonly count: number;
	}[];
	readonly findingsRejected: number;
	// The faults and rejected findings recorded before the period.
	readonly findingsBefore: number;
};

export type FaultsByItemReading = {
	readonly findingsByItem: ReadonlyMap<string, readonly FindingAndModels[]>;
	readonly workItems: readonly WorkItem[];
	readonly events: readonly RecordedEvent[];
	readonly from?: Temporal.Instant;
};

// A row for each work item with a fault or a rejected finding in the period:
// first those marked done, in the order the log marked them, then the others
// by the number of their ids. The work items are in the order created, which
// is the order of their numbers.
export function faultsByItemOf(
	reading: FaultsByItemReading,
): FaultsByItemRow[] {
	const doneAtOf = doneTimesIn(reading.events);
	const rows = reading.workItems.flatMap((workItem) =>
		rowOf(workItem, reading, doneAtOf),
	);
	const done = rows.filter((row) => row.doneAt !== undefined);
	const inOrderOfLog = [...doneAtOf.keys()];
	done.sort(
		(one, other) =>
			inOrderOfLog.indexOf(one.id) - inOrderOfLog.indexOf(other.id),
	);
	return [...done, ...rows.filter((row) => row.doneAt === undefined)];
}

// When each work item was first marked done, in the order of the log.
function doneTimesIn(
	events: readonly RecordedEvent[],
): Map<string, Temporal.Instant> {
	const doneTimes = new Map<string, Temporal.Instant>();
	for (const event of events) {
		if (event.kind === "item-finished" && !doneTimes.has(event.details.item)) {
			doneTimes.set(event.details.item, event.at);
		}
	}
	return doneTimes;
}

function rowOf(
	workItem: WorkItem,
	{ findingsByItem, from }: FaultsByItemReading,
	doneAtOf: ReadonlyMap<string, Temporal.Instant>,
): FaultsByItemRow[] {
	const counted = (findingsByItem.get(workItem.id) ?? []).filter(isCounted);
	const inPeriod = counted.filter(
		({ finding }) => !isBeforePeriod(finding.at, from),
	);
	if (inPeriod.length === 0) {
		return [];
	}
	const doneAt = doneAtOf.get(workItem.id);
	return [
		{
			id: workItem.id,
			title: workItem.title,
			status: workItem.status,
			...(workItem.status === "done" && doneAt !== undefined ? { doneAt } : {}),
			faults: faultsAgainstEach(inPeriod),
			findingsRejected: inPeriod.filter(isRejected).length,
			findingsBefore: counted.length - inPeriod.length,
		},
	];
}

function isCounted(entry: FindingAndModels): boolean {
	return isFault(entry.finding) || isRejected(entry);
}

function isBeforePeriod(time: Temporal.Instant, from?: Temporal.Instant) {
	return from !== undefined && isBefore(time, from);
}

// One entry for each name, by name.
function faultsAgainstEach(
	findings: readonly FindingAndModels[],
): FaultsByItemRow["faults"] {
	const counts = new Map<string, number>();
	for (const { finding } of faultsIn(findings)) {
		const name = countsAgainstNameOf(finding);
		counts.set(name, (counts.get(name) ?? 0) + 1);
	}
	return [...counts]
		.map(([name, count]) => ({ name, count }))
		.sort((one, other) => compareText(one.name, other.name));
}
