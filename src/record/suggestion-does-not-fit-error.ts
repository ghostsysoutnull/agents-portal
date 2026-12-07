// A suggestion's text is judged when it is made, and why when its state is
// set: each line says to do that again.
const WHAT_TO_DO_AGAIN = {
	text: "make the suggestion again",
	why: "set the state again",
} as const;

export class SuggestionDoesNotFitError extends Error {
	constructor(field: keyof typeof WHAT_TO_DO_AGAIN, problem: string) {
		super(
			`The suggestion's "${field}" does not fit: ${problem}. Fix it and ${WHAT_TO_DO_AGAIN[field]}.`,
		);
	}
}
