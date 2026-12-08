export class SessionNameDoesNotFitError extends Error {
	constructor(problem: string) {
		super(
			`The session's name does not fit: ${problem}. Fix it and claim again.`,
		);
	}
}
