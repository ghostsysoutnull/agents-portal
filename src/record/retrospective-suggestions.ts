import type { SetSuggestionState, SuggestionState } from "./event.ts";
import type { FaultKindsReading } from "./fault-kinds-reading.ts";
import type { RetrospectiveSpans } from "./retrospective-spans.ts";
import {
	isJudgement,
	type Suggestion,
	SuggestionsReading,
} from "./suggestions-reading.ts";

// A suggestion made by the retrospective, and the retrospective that set its
// state when the state is not made.
export type SuggestionOfRetrospective = Suggestion & {
	readonly stateSetBy?: number;
};

// A suggestion of another retrospective that this one judged.
export type JudgedSuggestion = {
	readonly suggestion: number;
	readonly text: string;
	readonly kindName: string;
	// The retrospective that made it.
	readonly retrospective: number;
	readonly state: SetSuggestionState;
	readonly why?: string;
};

export type SuggestionsOfRetrospective = {
	readonly suggestions: readonly SuggestionOfRetrospective[];
	readonly judged: readonly JudgedSuggestion[];
};

// The suggestions the retrospective made, and the judgements it passed, from
// one pass over the events.
export function suggestionsOfRetrospective(
	retrospective: number,
	project: string,
	{ spans, kinds }: { spans: RetrospectiveSpans; kinds: FaultKindsReading },
): SuggestionsOfRetrospective {
	const all = new SuggestionsReading(
		project,
		spans.events,
		kinds,
	).getSuggestions();
	const { setBy, judged } = replayStates(retrospective, spans, all);
	return {
		suggestions: all
			.filter((made) => made.retrospective === retrospective)
			.map((made) => withSetBy(made, setBy)),
		judged,
	};
}

function withSetBy(
	made: Suggestion,
	setBy: ReadonlyMap<number, number>,
): SuggestionOfRetrospective {
	const stateSetBy = setBy.get(made.number);
	return stateSetBy === undefined ? made : { ...made, stateSetBy };
}

type Replay = {
	// The retrospective that set each suggestion's state last.
	readonly setBy: ReadonlyMap<number, number>;
	readonly judged: readonly JudgedSuggestion[];
};

function replayStates(
	retrospective: number,
	spans: RetrospectiveSpans,
	all: readonly Suggestion[],
): Replay {
	const madeByNumber = new Map(all.map((made) => [made.number, made]));
	const states = new Map<number, SuggestionState>();
	const setBy = new Map<number, number>();
	const judged: JudgedSuggestion[] = [];
	for (const [position, event] of spans.events.entries()) {
		if (event.kind === "suggestion-made") {
			states.set(event.details.suggestion, "made");
		}
		if (event.kind === "suggestion-state-set") {
			const { suggestion, state, why } = event.details;
			const before = states.get(suggestion);
			const made = madeByNumber.get(suggestion);
			states.set(suggestion, state);
			setBy.set(suggestion, spans.numberAt(position));
			const isJudgedHere =
				made !== undefined &&
				before !== undefined &&
				made.retrospective !== retrospective &&
				spans.isInSpanOf(retrospective, position) &&
				isJudgement(before, state);
			if (isJudgedHere) {
				judged.push(judgementOf(made, { state, why }));
			}
		}
	}
	return { setBy, judged };
}

function judgementOf(
	{ number, text, kindName, retrospective }: Suggestion,
	{ state, why }: { state: SetSuggestionState; why?: string },
): JudgedSuggestion {
	return {
		suggestion: number,
		text,
		kindName,
		retrospective,
		state,
		...(why === undefined ? {} : { why }),
	};
}
