import type { ActivityEntry, NamedWorkItem } from "./activity-answer.ts";

// Lines of the feed that follow one another about one work item, under a
// heading that names it, or a line alone, with no heading.
export type FeedGroup = {
	readonly heading?: NamedWorkItem;
	readonly entries: readonly ActivityEntry[];
};

// In the order of the feed. A line with no work item ends a group, and so
// does a line of another work item.
export function feedGroupsOf(feed: readonly ActivityEntry[]): FeedGroup[] {
	const groupedEntries: ActivityEntry[][] = [];
	for (const entry of feed) {
		const last = groupedEntries.at(-1);
		if (last !== undefined && isOfSameWorkItem(last, entry)) {
			last.push(entry);
		} else {
			groupedEntries.push([entry]);
		}
	}
	return groupedEntries.map(groupOf);
}

function isOfSameWorkItem(
	entries: readonly ActivityEntry[],
	entry: ActivityEntry,
): boolean {
	const item = workItemOf(entry);
	return item !== undefined && item.item === workItemOf(entries[0])?.item;
}

// Only two lines or more have a heading.
function groupOf(entries: readonly ActivityEntry[]): FeedGroup {
	const heading = workItemOf(entries[0]);
	return entries.length < 2 || heading === undefined
		? { entries }
		: { heading, entries };
}

function workItemOf(entry?: ActivityEntry): NamedWorkItem | undefined {
	if (entry === undefined || !("item" in entry)) {
		return undefined;
	}
	const { item, itemTitle } = entry;
	return itemTitle === undefined ? { item } : { item, itemTitle };
}
