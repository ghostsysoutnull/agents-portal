import type { Group } from "../record/groups.ts";
import { projectKeyOf } from "../record/project-key-of.ts";
import type { WorkItem } from "../record/work-items.ts";
import type { PortalRecord } from "./portal-record.ts";

// How an answer names a slice or an epic beside something else: by its
// number and its title alone.
export function numberAndTitle({ number, title }: Group): object {
	return { number, title };
}

// Of the groups, those that one of the numbers names, in the groups' order,
// each once, by their number and their title.
export function namedAmong(
	groups: readonly Group[],
	numbers: readonly (number | undefined)[],
): object[] {
	const named = new Set(numbers);
	return groups.filter(({ number }) => named.has(number)).map(numberAndTitle);
}

// The number and the title of the slice a work item is in and of the epic it
// is in, each only if it is in one, and each with `archived` when it is. Only
// a done or an archived work item is in an archived one.
export function sliceAndEpicOf(
	{ slices, epics }: Pick<PortalRecord, "slices" | "epics">,
	{ id, slice, epic }: WorkItem,
): object {
	const project = projectKeyOf(id);
	return {
		...(slice === undefined
			? {}
			: {
					slice: {
						...numberAndTitle(slices.get({ project, slice })),
						...archivedMark(slices.isArchived({ project, slice })),
					},
				}),
		...(epic === undefined
			? {}
			: {
					epic: {
						...numberAndTitle(epics.get({ project, epic })),
						...archivedMark(epics.isArchived({ project, epic })),
					},
				}),
	};
}

function archivedMark(isArchived: boolean): object {
	return isArchived ? { archived: true } : {};
}
