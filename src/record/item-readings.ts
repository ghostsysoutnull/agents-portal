import type { RecordedEvent } from "./event.ts";
import { groupBy } from "./group-by.ts";
import type { RunAsRead } from "./run-reading.ts";
import { usageByItem } from "./usage-on-items.ts";
import type { WorkReading } from "./work-reading.ts";

// The reading of each work item that has a finding, made in one pass over the
// events and the usage: only the item's finding events and the runs' usage on
// it, so that nothing is searched again for each item.
export function readingsOfItemsWithFindings(
	work: WorkReading,
): Map<string, WorkReading> {
	const runsOnItems = runsByItem(work.runs);
	const readings = new Map<string, WorkReading>();
	for (const [item, events] of findingEventsByItem(work.events)) {
		readings.set(item, {
			events,
			runs: runsOnItems.get(item) ?? [],
			claims: work.claims,
		});
	}
	return readings;
}

function findingEventsByItem(
	events: readonly RecordedEvent[],
): Map<string, RecordedEvent[]> {
	const findings = events.filter(
		(event) =>
			event.kind === "finding-recorded" ||
			event.kind === "finding-rejected" ||
			event.kind === "finding-withdrawn",
	);
	return groupBy(findings, (event) =>
		"item" in event.details ? event.details.item : "",
	);
}

// Each run keeps only its usage on the item.
function runsByItem(runs: readonly RunAsRead[]): Map<string, RunAsRead[]> {
	const byItem = new Map<string, RunAsRead[]>();
	for (const run of runs) {
		for (const [item, usage] of usageByItem(run.usage)) {
			const ofItem = byItem.get(item) ?? [];
			ofItem.push({ ...run, usage });
			byItem.set(item, ofItem);
		}
	}
	return byItem;
}
