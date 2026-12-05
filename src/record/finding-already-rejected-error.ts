export class FindingAlreadyRejectedError extends Error {
	constructor(item: string, number: number) {
		super(
			`Finding ${number} of work item ${item} is rejected already: nothing is left to reject.`,
		);
	}
}
