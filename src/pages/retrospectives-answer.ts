import type { WorkItemStatus } from "./item-answer.ts";

// What GET /projects/{project}/retrospectives answers, as the Quality page
// reads it: times are text, and only the fields the page shows are named.

export type RetrospectiveAnswer = {
	readonly number: number;
	readonly item: string;
	// The session that started it, never one that took it over.
	readonly session: number;
	readonly sessionName?: string;
	readonly startedAt: string;
	readonly status: WorkItemStatus;
	// The session that holds its work item now, absent when none does.
	readonly heldBy?: number;
	readonly heldByName?: string;
	// Its work item's whole closing note, when it is done and has one.
	readonly summary?: string;
};

export type FaultKindAnswer = {
	readonly number: number;
	readonly name: string;
	readonly belongs: string;
	readonly faultsCaught: number;
	readonly findingsRejected: number;
};

export type SuggestionState = "made" | "in-effect" | "helped" | "withdrawn";

// Counts, never a rate: the page divides. The work items after are the ones
// first claimed since it took effect, and `unsorted` the findings on them under
// no kind.
export type SuggestionFigureAnswer = {
	readonly before: { readonly workItems: number; readonly findings: number };
	readonly after: {
		readonly workItems: number;
		readonly findings: number;
		readonly unsorted: number;
	};
};

// `commit` when it was put into effect, `why` when it was judged helped or
// withdrawn, `figure`, the figure now, while it is in effect or helped, and
// `figureJudged`, that of its newest judgement, when it was judged.
export type SuggestionAnswer = {
	readonly number: number;
	// The number of the retrospective that made it.
	readonly retrospective: number;
	readonly kindName: string;
	readonly text: string;
	readonly state: SuggestionState;
	readonly commit?: string;
	readonly why?: string;
	readonly figure?: SuggestionFigureAnswer;
	readonly figureJudged?: SuggestionFigureAnswer;
	// The retrospective that set the state now, on a retrospective's own page
	// and when the state is not made.
	readonly stateSetBy?: number;
};

// Only the signs that hold are there. `since` is the number of the newest
// retrospective, absent when there is none.
export type RetrospectiveDueAnswer = {
	readonly finished?: number;
	readonly causes?: number;
	readonly since?: number;
};

// The oldest findings under no kind, which the page only counts, and how many
// more there are.
export type UnsortedAnswer = {
	readonly findings: readonly object[];
	readonly rest: number;
};

export type RetrospectivesAnswer = {
	readonly retrospectives: readonly RetrospectiveAnswer[];
	readonly kinds: readonly FaultKindAnswer[];
	// In the order of their numbers.
	readonly suggestions: readonly SuggestionAnswer[];
	readonly unsorted: UnsortedAnswer;
	// Absent when none is due.
	readonly due?: RetrospectiveDueAnswer;
};
