export class KindDoesNotFitError extends Error {
	constructor(field: string, problem: string) {
		super(
			`The kind's "${field}" does not fit: ${problem}. Fix it and make the kind again.`,
		);
	}
}
