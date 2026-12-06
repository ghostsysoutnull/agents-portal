import { EPIC_KIND } from "./epics.ts";
import type { RecordedEvent } from "./event.ts";
import { SLICE_KIND } from "./slices.ts";
import { type TitledKind, titledThingsIn } from "./titled-things.ts";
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
	const slices = namedIn(events, SLICE_KIND);
	const epics = namedIn(events, EPIC_KIND);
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

// The things of one kind by their number.
function namedIn(
	events: readonly RecordedEvent[],
	kind: TitledKind,
): ReadonlyMap<number, NumberAndTitle> {
	return new Map(
		titledThingsIn(events, kind).map(({ number, title }) => [
			number,
			{ number, title },
		]),
	);
}

// The thing of that number under its key, or nothing for a work item in no
// such thing.
function placeOf(
	key: PlaceKey,
	number: number | undefined,
	things: ReadonlyMap<number, NumberAndTitle>,
): Partial<Record<PlaceKey, NumberAndTitle>> {
	const thing = number === undefined ? undefined : things.get(number);
	return thing === undefined ? {} : { [key]: thing };
}
