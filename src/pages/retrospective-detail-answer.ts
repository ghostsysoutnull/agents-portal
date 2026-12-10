import type { HistoryItem } from "./history-section.ts";
import type { FindingAnswer } from "./item-answer.ts";
import type {
	RetrospectiveAnswer,
	SuggestionAnswer,
	SuggestionFigureAnswer,
} from "./retrospectives-answer.ts";

// What GET /projects/{project}/retrospectives/{retrospective} answers, as the
// Retrospective page reads it: times are text, and only the fields the page
// shows are named.

export type DefectWithCauseAnswer = {
	readonly item: string;
	readonly title: string;
	readonly cause: string;
	readonly causeTitle: string;
};

// The money and the working time are absent when no run has usage on it.
export type FinishedWorkItemAnswer = {
	readonly item: string;
	readonly title: string;
	readonly kind: "feature" | "defect" | "task";
	readonly costUsd?: number;
	readonly workingMs?: number;
	readonly faultsCaught: number;
	readonly findingsRejected: number;
};

export type KindNowAnswer = {
	readonly kind: number;
	readonly name: string;
	readonly retrospective: number;
};

export type FindingUnderKindAnswer = FindingAnswer & {
	readonly item: string;
	readonly itemTitle: string;
	readonly movedTo?: KindNowAnswer;
};

export type KindOfRetrospectiveAnswer = {
	readonly number: number;
	readonly name: string;
	readonly belongs: string;
	readonly made?: true;
	readonly findings: readonly FindingUnderKindAnswer[];
};

export type JudgedAnswer = {
	readonly suggestion: number;
	readonly text: string;
	readonly kindName: string;
	// The retrospective that made it.
	readonly retrospective: number;
	readonly state: "helped" | "withdrawn";
	readonly why?: string;
	// The figure as it stood at this judgement. For a suggestion judged twice
	// it is not the suggestion's `figureJudged`, which is the newest's.
	readonly figure: SuggestionFigureAnswer;
};

export type RetrospectiveDetailAnswer = {
	readonly asOf: string;
	readonly retrospective: RetrospectiveAnswer & { readonly underWay?: true };
	readonly read: {
		readonly from?: number;
		readonly defects: readonly DefectWithCauseAnswer[];
		readonly workItems: readonly FinishedWorkItemAnswer[];
	};
	readonly kinds: readonly KindOfRetrospectiveAnswer[];
	readonly suggestions: readonly SuggestionAnswer[];
	readonly judged: readonly JudgedAnswer[];
	readonly history: readonly HistoryItem[];
};
