import type { AnswerPlace } from "../record/questions.ts";

// The shapes the REST API answers with, as the tools read them: JSON, with
// times as ISO 8601 text.

export type WorkItemLine = {
	readonly id: string;
	readonly kind: string;
	readonly title: string;
};

export type WorkItemAnswer = WorkItemLine & {
	readonly description: string;
	readonly status: string;
	readonly cause?: string;
};

export type NoteAnswer = {
	readonly text: string;
	readonly actor:
		| { readonly kind: "session"; readonly session: number }
		| { readonly kind: "api" };
};

export type FindingAnswer = {
	readonly number: number;
	readonly foundBy: string;
	readonly text: string;
	readonly countsAgainst?: string;
	readonly rejected?: true;
	readonly forLater?: string;
};

export type HandoffAnswer = {
	readonly session: number;
	readonly done: string;
	readonly left: string;
	readonly learned: string;
	readonly at: string;
};

// Each name is absent for a session with none.
export type BriefingAnswer = {
	readonly lastHandoff?: HandoffAnswer & { readonly sessionName?: string };
	readonly deadSessions: readonly {
		readonly session: number;
		readonly name?: string;
		readonly lastSignOfLife: string;
		readonly item?: WorkItemLine;
	}[];
	readonly claims: readonly (WorkItemLine & {
		readonly heldBy: number;
		readonly heldByName?: string;
	})[];
	readonly startedItems: readonly WorkItemLine[];
	readonly openItems: readonly WorkItemLine[];
	readonly openItemsNotShown: number;
	readonly retrospective?: BriefingRetrospectiveAnswer;
	readonly suggestionsWatched?: readonly SuggestionAnswer[];
};

// Each count is present only when its sign alone would make one due. Since
// is absent when there was no retrospective before.
export type RetrospectiveDueAnswer = {
	readonly finished?: number;
	readonly causes?: number;
	readonly since?: number;
};

export type RetrospectiveUnderWayAnswer = {
	readonly number: number;
	readonly heldBy?: number;
};

export type BriefingRetrospectiveAnswer =
	| { readonly due: RetrospectiveDueAnswer }
	| { readonly underWay: RetrospectiveUnderWayAnswer };

export type LeadAnswer = {
	readonly session: number;
	readonly briefing: BriefingAnswer;
};

export type ClaimAnswer = {
	readonly session: number;
	readonly sessionName?: string;
	readonly beganAt: string;
	readonly endedAt?: string;
};

// A work item with what the address answered about it: its notes always, and
// its claims, its findings, its cause and the defects it caused when the
// address reads them.
export type WorkItemDetail = {
	readonly item: WorkItemAnswer;
	readonly notes: readonly NoteAnswer[];
	readonly claims?: readonly ClaimAnswer[];
	readonly findings?: readonly FindingAnswer[];
	readonly cause?: WorkItemAnswer;
	readonly defectsCaused?: readonly WorkItemAnswer[];
};

// What a claim answers: the name is absent while the session has none.
export type ClaimedAnswer = WorkItemDetail & { readonly sessionName?: string };

// What recording a finding answers, with the finding it recorded.
export type FindingRecordedAnswer = WorkItemDetail & {
	readonly finding: FindingAnswer;
};

export type FinishAnswer = {
	readonly item: WorkItemAnswer;
	readonly retrospectiveDue?: RetrospectiveDueAnswer;
};

export type SessionAnswer = { readonly item?: WorkItemAnswer };

export type WorkItemMatchAnswer = {
	readonly item: string;
	readonly kind: string;
	readonly status: string;
	readonly title: string;
	readonly where: "title" | "description" | "note";
	readonly line: string;
};

export type HandoffMatchAnswer = {
	readonly session: number;
	readonly at: string;
	readonly where: "done" | "left" | "learned";
	readonly line: string;
};

export type SearchAnswer = {
	readonly matches: readonly (WorkItemMatchAnswer | HandoffMatchAnswer)[];
	readonly notShown: number;
};

export type RetrospectiveAnswer = {
	readonly number: number;
	readonly item: string;
	// The session that started it.
	readonly session: number;
	readonly startedAt: string;
	readonly status: string;
	readonly heldBy?: number;
};

export type FaultKindAnswer = {
	readonly number: number;
	readonly name: string;
	readonly belongs: string;
	readonly faultsCaught: number;
	readonly findingsRejected: number;
};

// A fault or a rejected finding under no kind.
export type UnsortedFindingAnswer = FindingAnswer & {
	readonly item: string;
	readonly at: string;
};

export type KindsAnswer = {
	readonly kinds: readonly FaultKindAnswer[];
};

// The oldest findings under no kind, and how many more there are.
export type UnsortedAnswer = {
	readonly unsorted: {
		readonly findings: readonly UnsortedFindingAnswer[];
		readonly rest: number;
	};
};

// Counts, never a rate: the text divides.
export type SuggestionFigureAnswer = {
	readonly before: { readonly workItems: number; readonly findings: number };
	readonly after: {
		readonly workItems: number;
		readonly findings: number;
		readonly unsorted: number;
	};
};

// `figure` is the figure now, while it is in effect or helped; `figureJudged`
// that of its newest judgement.
export type SuggestionAnswer = {
	readonly number: number;
	readonly retrospective: number;
	readonly kind: number;
	readonly kindName: string;
	readonly text: string;
	readonly state: "made" | "in-effect" | "helped" | "withdrawn";
	readonly commit?: string;
	readonly why?: string;
	readonly figure?: SuggestionFigureAnswer;
	readonly figureJudged?: SuggestionFigureAnswer;
};

export type SuggestionsAnswer = {
	readonly suggestions: readonly SuggestionAnswer[];
};

// What making a suggestion and setting its state answer.
export type SuggestionWrittenAnswer = SuggestionsAnswer & {
	readonly suggestion: SuggestionAnswer;
};

export type RetrospectivesAnswer = KindsAnswer &
	SuggestionsAnswer &
	UnsortedAnswer & {
		readonly retrospectives: readonly RetrospectiveAnswer[];
	};

export type KindMadeAnswer = KindsAnswer & {
	readonly kind: FaultKindAnswer;
};

export type SortAnswer = KindsAnswer &
	UnsortedAnswer & {
		readonly sorted: number;
		readonly unchanged: number;
	};

export type RetrospectiveStartAnswer = RetrospectivesAnswer & {
	readonly retrospective: RetrospectiveAnswer;
	readonly begun: "new" | "taken-over" | "already-held";
};

export type DefectWithCauseAnswer = {
	readonly item: string;
	readonly title: string;
	readonly cause: string;
	readonly causeTitle: string;
};

// The money and the working time are absent when there is no data.
export type FinishedWorkItemAnswer = {
	readonly item: string;
	readonly title: string;
	readonly kind: string;
	readonly costUsd?: number;
	readonly workingMs?: number;
	readonly faultsCaught: number;
	readonly findingsRejected: number;
};

// The number of the retrospective the period starts at is absent when it
// starts when the project began.
export type WorkSinceLastAnswer = {
	readonly retrospective?: number;
	readonly defects: readonly DefectWithCauseAnswer[];
	readonly workItems: readonly FinishedWorkItemAnswer[];
};

export type QuestionAnswer = {
	readonly number: number;
	readonly session: number;
	readonly state: "open" | "answered" | "closed";
	readonly answer?: string;
	readonly where?: AnswerPlace;
	readonly closedBecause?: "asked-again" | "handed-off" | "found-dead";
};

export type AskAnswer = {
	readonly question: QuestionAnswer;
};

// A question that was not open is answered as it holds.
export type AnsweredAnswer = {
	readonly recorded: boolean;
	readonly question: QuestionAnswer;
};

// The rest of the message is not read.
export type TellAnswer = {
	readonly message: { readonly number: number };
};

export type Refusal = {
	readonly refusal: string;
	// Present when the project named does not exist.
	readonly projects?: readonly { readonly key: string }[];
};
