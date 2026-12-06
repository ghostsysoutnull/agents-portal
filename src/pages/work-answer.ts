import type {
	FeedEntry,
	WorkItemAnswer,
	WorkItemPlace,
} from "./activity-answer.ts";

// What the activity answers of the work, as the Activity page reads it: times
// are text, and only the fields the page shows are named.

// A work item with the slice and the epic it is in now.
export type PlacedWorkItem = WorkItemAnswer & WorkItemPlace;

// A work item under way. It has heldBy and heldSince when a session holds it,
// and neither when none does.
export type StartedWorkItem = PlacedWorkItem & {
	readonly heldBy?: number;
	readonly heldSince?: string;
	readonly last: FeedEntry;
};

export type DoneTodayWorkItem = PlacedWorkItem & { readonly doneAt: string };

export type WorkAnswer = {
	readonly started: readonly StartedWorkItem[];
	readonly doneToday: readonly DoneTodayWorkItem[];
	readonly open: number;
};
