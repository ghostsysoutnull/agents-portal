import type {
	TimelineAnswer,
	TimelineSessionAnswer,
	TimelineSpendingAnswer,
} from "./timeline-answer.ts";

// What GET /activity answers, as the Activity page of all projects reads it:
// times are text, and only the fields the page shows are named.

// A project with its colour, how fast it spends now, and its lanes.
export type ProjectOnTimelineAnswer = {
	readonly key: string;
	readonly name: string;
	// From 1 to 6, in the order the projects were created.
	readonly colour: number;
	// None for a project of whose spending nothing is known.
	readonly spending?: TimelineSpendingAnswer;
	readonly sessions: readonly TimelineSessionAnswer[];
};

// The window and the spending are those of a project's timeline, for every
// project together.
export type AllProjectsActivityAnswer = Omit<TimelineAnswer, "sessions"> & {
	readonly projects: readonly ProjectOnTimelineAnswer[];
};
