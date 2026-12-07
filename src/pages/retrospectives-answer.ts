import type { WorkItemStatus } from "./item-answer.ts";

// What GET /projects/{project}/retrospectives answers, as the Quality page
// reads it: times are text, and only the fields the page shows are named.

export type RetrospectiveAnswer = {
	readonly number: number;
	readonly item: string;
	// The session that started it, never one that took it over.
	readonly session: number;
	readonly startedAt: string;
	readonly status: WorkItemStatus;
	// The session that holds its work item now, absent when none does.
	readonly heldBy?: number;
};

export type FaultKindAnswer = {
	readonly number: number;
	readonly name: string;
	readonly belongs: string;
	readonly faultsCaught: number;
	readonly findingsRejected: number;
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
	readonly unsorted: UnsortedAnswer;
	// Absent when none is due.
	readonly due?: RetrospectiveDueAnswer;
};
