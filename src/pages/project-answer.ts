import type {
	DeadSession,
	LiveSession,
	WorkItemAnswer,
} from "./activity-answer.ts";
import type { PricedUsageTotal } from "./item-answer.ts";

// What GET /projects/{project} answers, as the Project page reads it: times
// are text, and only the fields the page shows are named.

export type ProjectLiveSession = Omit<LiveSession, "runs">;

export type HandoffAnswer = {
	readonly session: number;
	readonly done: string;
	readonly left: string;
	readonly learned: string;
	readonly at: string;
};

// Held by a session, or by none.
export type StartedItem = WorkItemAnswer & { readonly heldBy?: number };

export type DoneItem = WorkItemAnswer & { readonly doneAt: string };

// An ended session has handed off at its end.
export type SessionAnswer = {
	readonly number: number;
	readonly agent: string;
	readonly startedAt: string;
	readonly lastSignOfLife: string;
} & (
	| { readonly state: "live" | "dead" }
	| { readonly state: "ended"; readonly endedAt: string }
);

// A session none of whose runs reported has no last report.
export type RecentSession = {
	readonly session: SessionAnswer;
	readonly usage: readonly PricedUsageTotal[];
	readonly time: { readonly workingMs: number };
	readonly lastReportAt?: string;
};

export type ProjectAnswer = {
	readonly project: { readonly key: string; readonly name: string };
	readonly counts: {
		readonly open: number;
		readonly started: number;
		readonly done: number;
	};
	readonly asOf: string;
	readonly sessions: readonly ProjectLiveSession[];
	readonly deadSessions: readonly DeadSession[];
	readonly lastHandoff?: HandoffAnswer;
	readonly startedItems: readonly StartedItem[];
	readonly openItems: readonly WorkItemAnswer[];
	readonly recentlyDone: readonly DoneItem[];
	readonly recentSessions: readonly RecentSession[];
};
