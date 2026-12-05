export class UnknownWorkItemError extends Error {
	constructor(id: string) {
		super(`There is no work item ${id}: list the project's work items.`);
	}
}
