export class InvalidInputError extends Error {
	constructor(field: string, problem: string) {
		super(
			`The input does not fit at "${field}": ${problem}. Fix it and call again.`,
		);
	}
}
