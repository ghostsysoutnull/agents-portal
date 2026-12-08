import type {
	PricedUsageTotal,
	RunAnswer,
	WorkItemAnswer,
} from "./activity-answer.ts";
import type { HandoffAnswer, SessionAnswer } from "./project-answer.ts";

// What GET /projects/{project}/sessions/{session} answers, as the Session page
// reads it: times are text, and only the fields the page shows are named.

export type SessionRunAnswer = RunAnswer & { readonly workingMs: number };

// A claim still held has no end.
export type SessionClaimAnswer = {
	readonly item: string;
	readonly title: string;
	readonly beganAt: string;
	readonly endedAt?: string;
};

export type SessionTimeAnswer = {
	readonly workingMs: number;
	readonly waitingMs: number;
	readonly unassignedWorkingMs: number;
};

// The share is absent while the session has no tokens.
export type OverheadAnswer = {
	readonly calls: number;
	readonly estimatedShare?: number;
};

// A name the session gave itself, and when.
export type NamingAnswer = {
	readonly name: string;
	readonly at: string;
};

// The work item it holds now, and its handoff, are each absent when it has
// none. Its namings are oldest first.
export type SessionDetailAnswer = {
	readonly asOf: string;
	readonly session: SessionAnswer;
	readonly runs: readonly SessionRunAnswer[];
	readonly claims: readonly SessionClaimAnswer[];
	readonly unassigned: readonly PricedUsageTotal[];
	readonly time: SessionTimeAnswer;
	readonly overhead: OverheadAnswer;
	readonly item?: WorkItemAnswer;
	readonly handoff?: HandoffAnswer;
	readonly namings: readonly NamingAnswer[];
};
