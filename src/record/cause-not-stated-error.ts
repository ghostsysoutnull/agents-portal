export class CauseNotStatedError extends Error {
	constructor(item: string) {
		super(
			`Work item ${item} is a defect: finish it again with the work item that caused it, or with the cause "unknown".`,
		);
	}
}
