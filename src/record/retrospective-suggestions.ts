import type { SetSuggestionState } from "./event.ts";
import type { FaultKindsReading } from "./fault-kinds-reading.ts";
import type { RetrospectiveSpans } from "./retrospective-spans.ts";
import type { SuggestionFigure } from "./suggestion-figures.ts";
import {
	type FiguresAsJudgedSource,
	type JudgementWithFigure,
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
	// The figure as it stood at this judgement. For a suggestion judged twice
	// it is not the suggestion's own `figureJudged`, which is the newest's.
	readonly figure: SuggestionFigure;
};

export type SuggestionsOfRetrospective = {
	readonly suggestions: readonly SuggestionOfRetrospective[];
	readonly judged: readonly JudgedSuggestion[];
};

// What the suggestions of a retrospective are read from.
export type SuggestionsSources = {
	readonly spans: RetrospectiveSpans;
	readonly kinds: FaultKindsReading;
	readonly figuresAsJudged: FiguresAsJudgedSource;
};

// The suggestions the retrospective made, and the judgements it passed.
export function suggestionsOfRetrospective(
	retrospective: number,
	project: string,
	{ spans, kinds, figuresAsJudged }: SuggestionsSources,
): SuggestionsOfRetrospective {
	const reading = new SuggestionsReading(
		project,
		{ events: spans.events, kinds },
		figuresAsJudged,
	);
	const all = reading.getSuggestions();
	const setBy = lastSetBy(spans);
	return {
		suggestions: all
			.filter((made) => made.retrospective === retrospective)
			.map((made) => withSetBy(made, setBy)),
		judged: judgedBy(retrospective, {
			spans,
			all,
			judgements: reading.getJudgements(),
		}),
	};
}

function withSetBy(
	made: Suggestion,
	setBy: ReadonlyMap<number, number>,
): SuggestionOfRetrospective {
	const stateSetBy = setBy.get(made.number);
	return stateSetBy === undefined ? made : { ...made, stateSetBy };
}

// The retrospective that set each suggestion's state last.
function lastSetBy(spans: RetrospectiveSpans): Map<number, number> {
	const setBy = new Map<number, number>();
	for (const [position, event] of spans.events.entries()) {
		if (event.kind === "suggestion-state-set") {
			setBy.set(event.details.suggestion, spans.numberAt(position));
		}
	}
	return setBy;
}

type JudgedSources = {
	readonly spans: RetrospectiveSpans;
	readonly all: readonly Suggestion[];
	readonly judgements: readonly JudgementWithFigure[];
};

// The judgements in its span of suggestions another retrospective made, oldest
// first.
function judgedBy(
	retrospective: number,
	{ spans, all, judgements }: JudgedSources,
): JudgedSuggestion[] {
	const madeByNumber = new Map(all.map((made) => [made.number, made]));
	return judgements.flatMap((judgement) => {
		const made = madeByNumber.get(judgement.suggestion);
		const isJudgedHere =
			made !== undefined &&
			made.retrospective !== retrospective &&
			spans.isInSpanOf(retrospective, judgement.position);
		return isJudgedHere ? [judgedSuggestionOf(made, judgement)] : [];
	});
}

function judgedSuggestionOf(
	{ number, text, kindName, retrospective }: Suggestion,
	{ state, why, figure }: JudgementWithFigure,
): JudgedSuggestion {
	return {
		suggestion: number,
		text,
		kindName,
		retrospective,
		state,
		...(why === undefined ? {} : { why }),
		figure,
	};
}
