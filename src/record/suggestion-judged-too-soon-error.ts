// The retrospective that put a suggestion into effect cannot judge it.
export class SuggestionJudgedTooSoonError extends Error {
	constructor(suggestion: number, retrospective: number) {
		super(
			`Suggestion ${suggestion} was put into effect by retrospective ${retrospective}, which is under way: a later retrospective judges it.`,
		);
	}
}
