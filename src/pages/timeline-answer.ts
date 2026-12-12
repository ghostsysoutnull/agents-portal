import type { AnswerPlace } from "../record/questions.ts";
import type { ActivityEntry, WorkItemAnswer } from "./activity-answer.ts";
import type { ContextAnswer } from "./session-context-pill.ts";

// What GET /projects/{project}/timeline answers, as the Activity page reads
// it: times are text, and only the fields the panel shows are named.

// What a run reported in one step of the window.
export type TimelineStepAnswer = {
	readonly at: string;
	readonly requests: number;
	readonly outputTokens: number;
	readonly tools: readonly string[];
	readonly recordedAt: string;
};

// A model and effort a run made model requests with, over the whole run.
export type TimelineModelAnswer = {
	readonly model: string;
	readonly effort?: string;
	readonly requests: number;
};

export type TimelineRunAnswer = {
	readonly subAgentId?: string;
	readonly subAgentType?: string;
	readonly startedAt: string;
	readonly startedAgainAt?: string;
	readonly finishedAt?: string;
	readonly lastReportAt?: string;
	readonly models: readonly TimelineModelAnswer[];
	readonly steps: readonly TimelineStepAnswer[];
};

// A question the session put to the human: waiting, answered or closed. Its
// end, when it has one, is its `answeredAt` or its `closedAt`.
export type TimelineQuestionAnswer = {
	readonly number: number;
	readonly text: string;
	readonly askedAt: string;
	readonly state: "open" | "answered" | "closed";
	readonly answer?: string;
	readonly where?: AnswerPlace;
	readonly answeredAt?: string;
	readonly closedAt?: string;
	readonly closedBecause?: "asked-again" | "handed-off" | "found-dead";
};

// What the model requests of the 60 seconds before a moment came to: their
// estimated money and output tokens, and how many they were.
export type TimelineSpendingAnswer = {
	readonly costUsd: number;
	readonly outputTokens: number;
	readonly requests: number;
};

export type TimelineSpendingMomentAnswer = TimelineSpendingAnswer & {
	readonly at: string;
};

// The project's figure of `asOf`, and of the start of each step of the
// window, oldest first, but for a moment whose figure counts no request.
export type TimelineProjectSpendingAnswer = {
	readonly now: TimelineSpendingAnswer;
	readonly trace: readonly TimelineSpendingMomentAnswer[];
};

export type TimelineSessionAnswer = {
	readonly session: { readonly number: number; readonly name?: string };
	readonly item?: WorkItemAnswer;
	readonly heldSince?: string;
	readonly humanSpokeAt?: string;
	readonly context?: ContextAnswer;
	readonly runs: readonly TimelineRunAnswer[];
	readonly happened: readonly ActivityEntry[];
	readonly questions: readonly TimelineQuestionAnswer[];
	// None for a session that has made no model request at all.
	readonly spending?: TimelineSpendingAnswer;
	readonly handoffStartedAt?: string;
};

export type TimelineAnswer = {
	readonly asOf: string;
	readonly minutes: number;
	readonly from: string;
	readonly stepSeconds: number;
	readonly spending: TimelineProjectSpendingAnswer;
	readonly sessions: readonly TimelineSessionAnswer[];
};
