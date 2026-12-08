import type { GroupCounts } from "./group-answer.ts";

// What GET /standings answers, as the Projects page reads it: times are text.

// A project with no handoff has no last handoff.
export type ProjectStandingAnswer = {
	readonly key: string;
	readonly name: string;
	readonly counts: GroupCounts;
	readonly openDefects: number;
	readonly liveSessions: number;
	// With the name its session has now, when it has one.
	readonly lastHandoff?: {
		readonly session: number;
		readonly sessionName?: string;
		readonly at: string;
	};
};

export type StandingsAnswer = {
	readonly asOf: string;
	// In the order they were created.
	readonly projects: readonly ProjectStandingAnswer[];
};
