import { type GroupInLine, groupTextFirst } from "./group-in-line.ts";

// A work item put into a slice or an epic that is archived.
export class GroupArchivedError extends Error {
	constructor(group: GroupInLine) {
		super(`${groupTextFirst(group)} is archived: restore it first.`);
	}
}
