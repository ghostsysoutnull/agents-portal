import { projectKeyOf } from "../record/project-key-of.ts";
import type { TitledThing } from "../record/titled-things.ts";
import type { WorkItem } from "../record/work-items.ts";
import type { PortalRecord } from "./portal-record.ts";

// How an answer names a slice or an epic beside something else: by its
// number and its title alone.
export function numberAndTitle({ number, title }: TitledThing): object {
	return { number, title };
}

// Of the things, those that one of the numbers names, in the things' order,
// each once, by their number and their title.
export function namedAmong(
	things: readonly TitledThing[],
	numbers: readonly (number | undefined)[],
): object[] {
	const named = new Set(numbers);
	return things.filter(({ number }) => named.has(number)).map(numberAndTitle);
}

// The number and the title of the slice a work item is in and of the epic it
// is in, each only if it is in one.
export function sliceAndEpicOf(
	{ slices, epics }: Pick<PortalRecord, "slices" | "epics">,
	{ id, slice, epic }: WorkItem,
): object {
	const project = projectKeyOf(id);
	return {
		...(slice === undefined
			? {}
			: { slice: numberAndTitle(slices.get({ project, slice })) }),
		...(epic === undefined
			? {}
			: { epic: numberAndTitle(epics.get({ project, epic })) }),
	};
}
