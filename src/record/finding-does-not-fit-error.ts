export class FindingDoesNotFitError extends Error {
	constructor(field: string, problem: string) {
		super(
			`The finding's "${field}" does not fit: ${problem}. Fix it and record the finding again.`,
		);
	}
}
