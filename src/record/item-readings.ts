import type { RecordedEvent } from "./event.ts";
import type { RunAsRead } from "./run-reading.ts";
import type { UsageEntry } from "./runs.ts";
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
	const byItem = new Map<string, RecordedEvent[]>();
	for (const event of events) {
		if (
			event.kind === "finding-recorded" ||
			event.kind === "finding-rejected" ||
			event.kind === "finding-withdrawn"
		) {
			const { item } = event.details;
			growing(byItem, item).push(event);
		}
	}
	return byItem;
}

// Each run keeps only its usage on the item.
function runsByItem(runs: readonly RunAsRead[]): Map<string, RunAsRead[]> {
	const byItem = new Map<string, RunAsRead[]>();
	for (const run of runs) {
		for (const [item, usage] of usageByItem(run.usage)) {
			growing(byItem, item).push({ ...run, usage });
		}
	}
	return byItem;
}

function usageByItem(usage: readonly UsageEntry[]): Map<string, UsageEntry[]> {
	const byItem = new Map<string, UsageEntry[]>();
	for (const entry of usage) {
		if (entry.item !== undefined) {
			growing(byItem, entry.item).push(entry);
		}
	}
	return byItem;
}

// The list of the key, put in the map when it is not there yet.
function growing<Item>(lists: Map<string, Item[]>, key: string): Item[] {
	const list = lists.get(key) ?? [];
	lists.set(key, list);
	return list;
}
