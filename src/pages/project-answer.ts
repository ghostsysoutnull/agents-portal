import type {
	DeadSession,
	LiveSession,
	PricedUsageTotal,
	WorkItemAnswer,
} from "./activity-answer.ts";
import type { GroupSummary, NumberAndTitle } from "./group-answer.ts";

// What GET /projects/{project} answers, as the Project page reads it: times
// are text, and only the fields the page shows are named.

export type ProjectLiveSession = Omit<LiveSession, "runs">;

// The name is that of the last handoff's session in the project's answer, and
// absent in the session's own, where the session is named.
export type HandoffAnswer = {
	readonly session: number;
	readonly sessionName?: string;
	readonly done: string;
	readonly left: string;
	readonly learned: string;
	readonly at: string;
};

// In a slice, by its number, or in none.
export type ProjectWorkItem = WorkItemAnswer & { readonly slice?: number };

// Held by a session, or by none.
export type StartedItem = ProjectWorkItem & {
	readonly heldBy?: number;
	readonly heldByName?: string;
};

export type DoneItem = ProjectWorkItem & { readonly doneAt: string };

// An ended session has handed off at its end.
export type SessionAnswer = {
	readonly number: number;
	readonly name?: string;
	readonly agent: string;
	readonly startedAt: string;
	readonly lastSignOfLife: string;
} & (
	| { readonly state: "live" | "dead" }
	| { readonly state: "ended"; readonly endedAt: string }
);

// What all the runs of a session spent, its time, and when the last of them
// reported, which is absent when none of them did.
export type SessionSpending = {
	readonly usage: readonly PricedUsageTotal[];
	readonly time: { readonly workingMs: number };
	readonly lastReportAt?: string;
};

export type RecentSession = {
	readonly session: SessionAnswer;
} & SessionSpending;

// The commits not pushed, each counted once, and so many under each branch of
// the clone that has any, in the order of their names.
export type CommitsNotPushedAnswer = {
	readonly count: number;
	readonly branches: readonly {
		readonly name: string;
		readonly count: number;
	}[];
};

export type ProjectAnswer = {
	readonly project: { readonly key: string; readonly name: string };
	readonly counts: {
		readonly open: number;
		readonly started: number;
		readonly done: number;
		readonly archived: number;
	};
	readonly asOf: string;
	readonly sessions: readonly ProjectLiveSession[];
	readonly deadSessions: readonly DeadSession[];
	readonly lastHandoff?: HandoffAnswer;
	// In their order.
	readonly slices: readonly GroupSummary[];
	// In the order of their numbers.
	readonly epics: readonly GroupSummary[];
	readonly startedItems: readonly StartedItem[];
	readonly openItems: readonly ProjectWorkItem[];
	readonly recentlyDone: readonly DoneItem[];
	// The archived slices a work item of recentlyDone is in, in the order of
	// their numbers. Absent when there is none.
	readonly archivedSlices?: readonly NumberAndTitle[];
	readonly recentSessions: readonly RecentSession[];
	// Absent while the portal has no commit of the project.
	readonly commitsNotPushed?: CommitsNotPushedAnswer;
	// The web address of the project's repository on GitHub, absent while
	// the portal has no remote of the project.
	readonly repositoryWeb?: string;
};
