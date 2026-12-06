export class DoneWorkItemNotArchivedError extends Error {
	constructor(item: string) {
		super(`Work item ${item} is done: done work is not archived.`);
	}
}
