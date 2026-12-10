import type { ProjectIdentity } from "./activity-head.ts";
import type { SessionAnswer, SessionSpending } from "./project-answer.ts";

// What GET /projects/{project}/sessions answers, as the Sessions page reads
// it: times are text, and only the fields the page shows are named.

// A session with what it spent among its own fields.
export type ListedSession = SessionAnswer & SessionSpending;

export type SessionsAnswer = {
	readonly asOf: string;
	readonly project: ProjectIdentity;
	// By number, the first first.
	readonly sessions: readonly ListedSession[];
};
