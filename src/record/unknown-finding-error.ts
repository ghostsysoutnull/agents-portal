export class UnknownFindingError extends Error {
	constructor(item: string, number: number | string) {
		super(
			`Work item ${item} has no finding ${number}: read the work item for the numbers of its findings.`,
		);
	}
}
