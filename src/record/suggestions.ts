import type { NewEvent, SetSuggestionState } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import {
	type FaultKinds,
	type KindsAndUnsorted,
	kindsAndUnsortedIn,
} from "./fault-kinds.ts";
import { SuggestionDoesNotFitError } from "./suggestion-does-not-fit-error.ts";
import {
	type FiguresAsJudgedSource,
	type RecordedSuggestion,
	type Suggestion,
	SuggestionsReading,
	withStateSet,
} from "./suggestions-reading.ts";
import { SuggestionsUsedUpError } from "./suggestions-used-up-error.ts";
import { findFirstProblem, LINE_TEXT_PROBLEMS } from "./text-problems.ts";

// The most suggestions one retrospective makes, so that the rules do not
// pile up.
const MOST_SUGGESTIONS_OF_A_RETROSPECTIVE = 3;

export type NewSuggestion = {
	readonly project: string;
	readonly session: number;
	readonly text: string;
	readonly kind: number;
};

// In effect takes the commit, helped and withdrawn take why.
export type NewSuggestionState = {
	readonly project: string;
	readonly session: number;
	readonly suggestion: number;
	readonly state: SetSuggestionState;
	readonly commit?: string;
	readonly why?: string;
};

export type KindsSuggestionsAndUnsorted = KindsAndUnsorted & {
	readonly suggestions: readonly Suggestion[];
};

// What Suggestions is put together from. The readings keep the figures as
// judged.
export type SuggestionsParts = {
	readonly log: EventLog;
	readonly faultKinds: FaultKinds;
	readonly readings: FiguresAsJudgedSource;
};

// Makes a project's suggestions and sets their states, for the retrospective
// under way. Each call reads the project's events once, whatever the number
// of suggestions and work items. The figures as judged come from the
// readings, which keep them.
export class Suggestions {
	readonly #log: EventLog;
	readonly #faultKinds: FaultKinds;
	readonly #readings: FiguresAsJudgedSource;

	constructor({ log, faultKinds, readings }: SuggestionsParts) {
		this.#log = log;
		this.#faultKinds = faultKinds;
		this.#readings = readings;
	}

	// The text, then the kind, then the count of the retrospective's
	// suggestions.
	make(
		newSuggestion: NewSuggestion,
		retrospective: number,
	): RecordedSuggestion {
		const { project, text, kind } = newSuggestion;
		requireFits("text", text);
		const reading = this.#read(project);
		reading.requireKind(kind);
		requireRoomIn(reading, retrospective);
		const made: RecordedSuggestion = {
			number: reading.nextNumber(),
			retrospective,
			kind,
			text,
			state: "made",
		};
		this.#log.add(suggestionMadeEvent(newSuggestion, made));
		return made;
	}

	// The suggestion, then why, then the move.
	setState(
		newState: NewSuggestionState,
		retrospective: number,
	): RecordedSuggestion {
		const { suggestion, state, why } = newState;
		const reading = this.#read(newState.project);
		const recorded = reading.getRecorded(suggestion);
		if (why !== undefined) {
			requireFits("why", why);
		}
		reading.requireMoveAllowed({ suggestion, state, retrospective });
		const event = stateSetEvent(newState);
		this.#log.add(event);
		return withStateSet(recorded, event.details);
	}

	// In the order of their numbers.
	getAll(project: string): readonly Suggestion[] {
		return this.#read(project).getSuggestions();
	}

	getWatched(project: string): readonly Suggestion[] {
		return this.#read(project).getWatched();
	}

	// The suggestions with the kinds and the findings their figures are worked
	// out from.
	getWithKindsAndUnsorted(project: string): KindsSuggestionsAndUnsorted {
		const { kinds, suggestions } = this.#readWithKinds(project);
		return {
			...kindsAndUnsortedIn(kinds),
			suggestions: suggestions.getSuggestions(),
		};
	}

	#read(project: string): SuggestionsReading {
		return this.#readWithKinds(project).suggestions;
	}

	// The figures need the kinds' findings, so both come from one read.
	#readWithKinds(project: string) {
		const read = this.#faultKinds.read(project);
		return {
			kinds: read.kinds,
			suggestions: new SuggestionsReading(project, read, this.#readings),
		};
	}
}

function requireFits(field: "text" | "why", value: string): void {
	const problem = findFirstProblem(value, LINE_TEXT_PROBLEMS);
	if (problem !== undefined) {
		throw new SuggestionDoesNotFitError(field, problem);
	}
}

// Every suggestion the retrospective made counts, a withdrawn one included.
function requireRoomIn(
	reading: SuggestionsReading,
	retrospective: number,
): void {
	const made = reading.countMadeBy(retrospective);
	if (made >= MOST_SUGGESTIONS_OF_A_RETROSPECTIVE) {
		throw new SuggestionsUsedUpError(retrospective, made);
	}
}

function suggestionMadeEvent(
	{ project, session }: NewSuggestion,
	{ number, retrospective, kind, text }: RecordedSuggestion,
): NewEvent {
	return {
		project,
		actor: { kind: "session", session },
		kind: "suggestion-made",
		details: { suggestion: number, retrospective, kind, text },
	};
}

// The commit or why, as given.
function stateSetEvent({
	project,
	session,
	suggestion,
	state,
	commit,
	why,
}: NewSuggestionState): Extract<NewEvent, { kind: "suggestion-state-set" }> {
	return {
		project,
		actor: { kind: "session", session },
		kind: "suggestion-state-set",
		details: {
			suggestion,
			state,
			...(commit === undefined ? {} : { commit }),
			...(why === undefined ? {} : { why }),
		},
	};
}
