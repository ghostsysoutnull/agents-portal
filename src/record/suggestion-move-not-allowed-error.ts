import type { SuggestionState } from "./event.ts";

export class SuggestionMoveNotAllowedError extends Error {
	constructor(suggestion: number, from: SuggestionState, to: SuggestionState) {
		super(
			`Suggestion ${suggestion} cannot go from ${from} to ${to}: made goes to in-effect or withdrawn, in-effect to helped or withdrawn, helped to withdrawn, and withdrawn is the end.`,
		);
	}
}
