import type { RecordedEvent, SuggestionState } from "./event.ts";

// The suggestions a retrospective made, counted by their state now.
export type SuggestionCounts = {
	readonly made: number;
	readonly inEffect: number;
	readonly helped: number;
	readonly withdrawn: number;
};

export const NO_SUGGESTIONS: SuggestionCounts = {
	made: 0,
	inEffect: 0,
	helped: 0,
	withdrawn: 0,
};

const COUNT_OF_STATE: Readonly<
	Record<SuggestionState, keyof SuggestionCounts>
> = {
	made: "made",
	"in-effect": "inEffect",
	helped: "helped",
	withdrawn: "withdrawn",
};

type MadeAndState = {
	readonly retrospective: number;
	readonly state: SuggestionState;
};

// The counts of each retrospective that made a suggestion, by its number. Read
// from the events alone: no figure is worked out.
export function countSuggestionsIn(
	events: readonly RecordedEvent[],
): Map<number, SuggestionCounts> {
	const counts = new Map<number, SuggestionCounts>();
	for (const { retrospective, state } of suggestionsIn(events).values()) {
		const before = counts.get(retrospective) ?? NO_SUGGESTIONS;
		const key = COUNT_OF_STATE[state];
		counts.set(retrospective, { ...before, [key]: before[key] + 1 });
	}
	return counts;
}

// By number: the retrospective that made each, and its state now.
function suggestionsIn(
	events: readonly RecordedEvent[],
): Map<number, MadeAndState> {
	const suggestions = new Map<number, MadeAndState>();
	for (const event of events) {
		if (event.kind === "suggestion-made") {
			const { suggestion, retrospective } = event.details;
			suggestions.set(suggestion, { retrospective, state: "made" });
		}
		if (event.kind === "suggestion-state-set") {
			const { suggestion, state } = event.details;
			const made = suggestions.get(suggestion);
			if (made !== undefined) {
				suggestions.set(suggestion, { ...made, state });
			}
		}
	}
	return suggestions;
}
