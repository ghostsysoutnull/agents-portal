export class SuggestionsUsedUpError extends Error {
	constructor(retrospective: number, made: number) {
		super(
			`Retrospective ${retrospective} has made ${made} suggestions already, the most one retrospective makes.`,
		);
	}
}
