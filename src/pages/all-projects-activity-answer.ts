import type {
	ActivityEntry,
	WaitingQuestionAnswer,
} from "./activity-answer.ts";
import type {
	TimelineAnswer,
	TimelineSessionAnswer,
	TimelineSpendingAnswer,
} from "./timeline-answer.ts";
import type { StartedWorkItem } from "./work-answer.ts";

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

// A question that waits, as its project's activity gives it, with the
// project's key.
export type AllProjectsQuestionAnswer = WaitingQuestionAnswer & {
	readonly project: string;
};

// A work item a session holds, as its project's activity gives it among its
// work items under way, with the project's key.
export type AllProjectsWorkItemAnswer = StartedWorkItem & {
	readonly project: string;
};

// An entry of a project's feed, as its project's activity gives it, with the
// project's key.
export type AllProjectsFeedEntry = ActivityEntry & {
	readonly project: string;
};

// The window and the spending are those of a project's timeline, for every
// project together.
export type AllProjectsActivityAnswer = Omit<TimelineAnswer, "sessions"> & {
	readonly projects: readonly ProjectOnTimelineAnswer[];
	// The one asked first first.
	readonly questions: readonly AllProjectsQuestionAnswer[];
	// In the order of the projects.
	readonly work: readonly AllProjectsWorkItemAnswer[];
	// The newest first, at most 20.
	readonly feed: readonly AllProjectsFeedEntry[];
};
