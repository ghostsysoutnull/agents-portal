import type { AnswerPlace } from "../record/questions.ts";
import type { ActivityEntry, WorkItemAnswer } from "./activity-answer.ts";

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

export type TimelineSessionAnswer = {
	readonly session: { readonly number: number; readonly name?: string };
	readonly item?: WorkItemAnswer;
	readonly heldSince?: string;
	readonly runs: readonly TimelineRunAnswer[];
	readonly happened: readonly ActivityEntry[];
	readonly questions: readonly TimelineQuestionAnswer[];
};

export type TimelineAnswer = {
	readonly asOf: string;
	readonly minutes: number;
	readonly from: string;
	readonly stepSeconds: number;
	readonly sessions: readonly TimelineSessionAnswer[];
};
