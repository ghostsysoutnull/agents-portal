export class WorkItemArchivedError extends Error {
	constructor(item: string) {
		super(`Work item ${item} is archived: restore it first.`);
	}
}
