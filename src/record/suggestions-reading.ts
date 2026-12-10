import type {
	RecordedEvent,
	SetSuggestionState,
	SuggestionMadeDetails,
	SuggestionState,
	SuggestionStateSetDetails,
} from "./event.ts";
import type { KindsRead } from "./fault-kinds.ts";
import type { FaultKindsReading } from "./fault-kinds-reading.ts";
import type { Judgement, WithFigureAsJudged } from "./figures-as-judged.ts";
import type { ProjectReadings } from "./project-readings.ts";
import {
	type SuggestionFigure,
	SuggestionFigures,
} from "./suggestion-figures.ts";
import { SuggestionJudgedTooSoonError } from "./suggestion-judged-too-soon-error.ts";
import { SuggestionMoveNotAllowedError } from "./suggestion-move-not-allowed-error.ts";
import { UnknownSuggestionError } from "./unknown-suggestion-error.ts";

// A suggestion as its events tell it.
export type RecordedSuggestion = {
	readonly number: number;
	// The one under way when it was made.
	readonly retrospective: number;
	readonly kind: number;
	readonly text: string;
	readonly state: SuggestionState;
	// The commit that put it into effect, absent when it never was.
	readonly commit?: string;
	// The newest, absent when it was never judged helped or withdrawn.
	readonly why?: string;
};

// With its kind's name. `figure` is the figure now, while it is in effect or
// helped. `figureJudged` is that of its newest judgement, when it was judged.
export type Suggestion = RecordedSuggestion & {
	readonly kindName: string;
	readonly figure?: SuggestionFigure;
	readonly figureJudged?: SuggestionFigure;
};

// A judgement as its suggestion-state-set tells it.
type KeptJudgement = Judgement & {
	readonly suggestion: number;
	readonly state: SetSuggestionState;
	readonly why?: string;
};

export type JudgementWithFigure = WithFigureAsJudged<KeptJudgement>;

// Where the figures as judged are kept.
export type FiguresAsJudgedSource = Pick<
	ProjectReadings,
	"readFiguresAsJudged"
>;

// A move of a suggestion asked for while the retrospective is under way.
export type SuggestionMove = {
	readonly suggestion: number;
	readonly state: SetSuggestionState;
	readonly retrospective: number;
};

// Where the suggestion took effect in the log's order, and the retrospective
// under way then. A state is set only while one is under way.
type TookEffect = {
	readonly position: number;
	readonly by: number | undefined;
};

type KeptSuggestion = RecordedSuggestion & { readonly tookEffect?: TookEffect };

type SuggestionsAndJudgements = {
	// By number, in the order made.
	readonly suggestions: Map<number, KeptSuggestion>;
	// In the log's order.
	readonly judgements: KeptJudgement[];
};

const MOVES: Readonly<Record<SuggestionState, readonly SuggestionState[]>> = {
	made: ["in-effect", "withdrawn"],
	"in-effect": ["helped", "withdrawn"],
	helped: ["withdrawn"],
	withdrawn: [],
};

// A judgement goes from one of the first to one of the second. Made to
// withdrawn is not one.
const JUDGED_FROM: readonly SuggestionState[] = ["in-effect", "helped"];
const JUDGED_AS: readonly SuggestionState[] = ["helped", "withdrawn"];

function isJudgement(from: SuggestionState, to: SuggestionState): boolean {
	return JUDGED_FROM.includes(from) && JUDGED_AS.includes(to);
}

// What one read of a project's events tells of its suggestions.
export class SuggestionsReading {
	readonly #project: string;
	readonly #kinds: FaultKindsReading;
	readonly #figures: SuggestionFigures;
	readonly #figuresAsJudged: FiguresAsJudgedSource;
	// By number, in the order made.
	readonly #suggestions: ReadonlyMap<number, KeptSuggestion>;
	// In the log's order.
	readonly #judgements: readonly KeptJudgement[];

	constructor(
		project: string,
		{ events, kinds }: KindsRead,
		figuresAsJudged: FiguresAsJudgedSource,
	) {
		this.#project = project;
		this.#kinds = kinds;
		this.#figures = new SuggestionFigures(events, kinds);
		this.#figuresAsJudged = figuresAsJudged;
		const { suggestions, judgements } = suggestionsIn(events);
		this.#suggestions = suggestions;
		this.#judgements = judgements;
	}

	nextNumber(): number {
		return this.#suggestions.size + 1;
	}

	// Whatever their states now.
	countMadeBy(retrospective: number): number {
		return [...this.#suggestions.values()].filter(
			(kept) => kept.retrospective === retrospective,
		).length;
	}

	requireKind(kind: number): void {
		this.#kinds.requireKind(kind);
	}

	getRecorded(number: number): RecordedSuggestion {
		const { tookEffect, ...recorded } = this.#getKept(number);
		return recorded;
	}

	// A judgement by the retrospective that put it into effect is refused
	// before a move that is not allowed.
	requireMoveAllowed({
		suggestion,
		state,
		retrospective,
	}: SuggestionMove): void {
		const kept = this.#getKept(suggestion);
		if (
			isJudgement(kept.state, state) &&
			kept.tookEffect?.by === retrospective
		) {
			throw new SuggestionJudgedTooSoonError(suggestion, retrospective);
		}
		if (!MOVES[kept.state].includes(state)) {
			throw new SuggestionMoveNotAllowedError(suggestion, kept.state, state);
		}
	}

	// In the order of their numbers.
	getSuggestions(): Suggestion[] {
		const judgements = this.getJudgements();
		return [...this.#suggestions.values()].map((kept) =>
			withFigureJudged(this.#withFigure(kept), judgements),
		);
	}

	// Oldest first, each with the figure as it stood then.
	getJudgements(): JudgementWithFigure[] {
		return this.#figuresAsJudged.readFiguresAsJudged(
			this.#project,
			this.#judgements,
		);
	}

	// Those in effect, not judged yet.
	getWatched(): Suggestion[] {
		return [...this.#suggestions.values()]
			.filter(({ state }) => state === "in-effect")
			.map((kept) => this.#withFigure(kept));
	}

	#getKept(number: number): KeptSuggestion {
		const kept = this.#suggestions.get(number);
		if (kept === undefined) {
			throw new UnknownSuggestionError(this.#project, number);
		}
		return kept;
	}

	// A withdrawn suggestion's change is out of the instructions, so it has no
	// figure now.
	#withFigure({ tookEffect, ...recorded }: KeptSuggestion): Suggestion {
		const kindName = this.#kinds.getKindName(recorded.kind);
		if (tookEffect === undefined || recorded.state === "withdrawn") {
			return { ...recorded, kindName };
		}
		const figure = this.#figures.figureOf(recorded.kind, tookEffect.position);
		return { ...recorded, kindName, figure };
	}
}

// The figure of its newest judgement, as its why is the newest's.
function withFigureJudged(
	suggestion: Suggestion,
	judgements: readonly JudgementWithFigure[],
): Suggestion {
	const newest = judgements.findLast(
		(judged) => judged.suggestion === suggestion.number,
	);
	return newest === undefined
		? suggestion
		: { ...suggestion, figureJudged: newest.figure };
}

// The suggestion as it is once the state is set. It keeps its commit when it
// is judged.
export function withStateSet<Kept extends RecordedSuggestion>(
	suggestion: Kept,
	{ state, commit, why }: SuggestionStateSetDetails,
): Kept {
	return {
		...suggestion,
		state,
		...(commit === undefined ? {} : { commit }),
		...(why === undefined ? {} : { why }),
	};
}

function suggestionsIn(
	events: readonly RecordedEvent[],
): SuggestionsAndJudgements {
	const read: SuggestionsAndJudgements = {
		suggestions: new Map(),
		judgements: [],
	};
	let underWay: number | undefined;
	for (const [position, event] of events.entries()) {
		switch (event.kind) {
			case "retrospective-started":
				underWay = event.details.retrospective;
				break;
			case "suggestion-made":
				read.suggestions.set(event.details.suggestion, madeOf(event.details));
				break;
			case "suggestion-state-set":
				applyStateSet(read, event.details, { position, by: underWay });
				break;
		}
	}
	return read;
}

function applyStateSet(
	{ suggestions, judgements }: SuggestionsAndJudgements,
	details: SuggestionStateSetDetails,
	stateSet: TookEffect,
): void {
	const kept = suggestions.get(details.suggestion);
	if (kept !== undefined) {
		judgements.push(...judgementsOf(kept, details, stateSet.position));
		suggestions.set(kept.number, afterStateSet(kept, details, stateSet));
	}
}

// None when the move is not a judgement.
function judgementsOf(
	kept: KeptSuggestion,
	{ state, why }: SuggestionStateSetDetails,
	position: number,
): KeptJudgement[] {
	if (kept.tookEffect === undefined || !isJudgement(kept.state, state)) {
		return [];
	}
	return [
		{
			position,
			kind: kept.kind,
			tookEffectAt: kept.tookEffect.position,
			suggestion: kept.number,
			state,
			...(why === undefined ? {} : { why }),
		},
	];
}

function madeOf({
	suggestion,
	retrospective,
	kind,
	text,
}: SuggestionMadeDetails): KeptSuggestion {
	return { number: suggestion, retrospective, kind, text, state: "made" };
}

// Only a move to in effect is where it took effect.
function afterStateSet(
	kept: KeptSuggestion,
	details: SuggestionStateSetDetails,
	tookEffect: TookEffect,
): KeptSuggestion {
	const changed = withStateSet(kept, details);
	return details.state === "in-effect" ? { ...changed, tookEffect } : changed;
}
