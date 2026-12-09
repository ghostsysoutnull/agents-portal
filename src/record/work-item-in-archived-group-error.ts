import { type GroupInLine, groupText } from "./group-in-line.ts";

// An archived work item brought back while the slice or the epic it is in is
// archived.
export class WorkItemInArchivedGroupError extends Error {
	constructor(item: string, group: GroupInLine) {
		const named = groupText(group);
		super(
			`${item} is in ${named}, which is archived: take it out or restore ${named} first.`,
		);
	}
}
