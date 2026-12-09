import { EPIC_RECORDING } from "./epics.ts";
import type { RecordedEvent } from "./event.ts";
import { type GroupRecording, groupsIn } from "./groups.ts";
import { SLICE_RECORDING } from "./slices.ts";
import type { WorkItem } from "./work-items.ts";

// A slice or an epic as an entry names it: by its number and its title alone.
export type NumberAndTitle = {
	readonly number: number;
	readonly title: string;
};

// What an entry of the feed says of its work item as it is now: its title,
// and the slice and the epic it is in, each absent when it is in none.
export type WorkItemNow = {
	readonly itemTitle: string;
	readonly itemSlice?: NumberAndTitle;
	readonly itemEpic?: NumberAndTitle;
};

type PlaceKey = "itemSlice" | "itemEpic";

// Each work item of the events as it is now, by its id.
export function workItemsNowIn(
	events: readonly RecordedEvent[],
	workItems: readonly WorkItem[],
): ReadonlyMap<string, WorkItemNow> {
	const slices = namedIn(events, SLICE_RECORDING);
	const epics = namedIn(events, EPIC_RECORDING);
	return new Map(
		workItems.map(({ id, title, slice, epic }) => [
			id,
			{
				itemTitle: title,
				...placeOf("itemSlice", slice, slices),
				...placeOf("itemEpic", epic, epics),
			},
		]),
	);
}

// The groups of one field by their number.
function namedIn(
	events: readonly RecordedEvent[],
	recording: GroupRecording,
): ReadonlyMap<number, NumberAndTitle> {
	return new Map(
		groupsIn(events, recording).map(({ number, title }) => [
			number,
			{ number, title },
		]),
	);
}

// The group of that number under its key, or nothing for a work item in no
// such group.
function placeOf(
	key: PlaceKey,
	number: number | undefined,
	groups: ReadonlyMap<number, NumberAndTitle>,
): Partial<Record<PlaceKey, NumberAndTitle>> {
	const group = number === undefined ? undefined : groups.get(number);
	return group === undefined ? {} : { [key]: group };
}
