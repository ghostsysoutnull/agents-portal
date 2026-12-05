export class WorkItemDoneError extends Error {
	constructor(item: string) {
		super(
			`Work item ${item} is done and is never reopened: file a defect for what is wrong with it.`,
		);
	}
}
