import type {
	ItemPlacedDetails,
	ItemPlacedInEpicDetails,
} from "./activity-answer.ts";
import type { ActorAnswer, WholeWorkItem } from "./item-answer.ts";

// How the answers hold a slice and an epic alike, as the pages read them:
// times are text, and only the fields the pages show are named.

// A slice's state when its work items are all done is "to-be-checked"; an
// epic's is "all-done".
export type GroupState =
	| "open"
	| "under-way"
	| "to-be-checked"
	| "all-done"
	| "archived";

export type GroupCounts = {
	readonly open: number;
	readonly started: number;
	readonly done: number;
};

// A slice or an epic named beside something else.
export type NumberAndTitle = {
	readonly number: number;
	readonly title: string;
};

// A slice or an epic as a project's answer lists it, without its description.
export type GroupSummary = NumberAndTitle & {
	readonly state: GroupState;
	readonly counts: GroupCounts;
};

type GroupEventBody =
	| {
			readonly kind:
				| "slice-created"
				| "epic-created"
				| "slice-archived"
				| "epic-archived"
				| "slice-restored"
				| "epic-restored";
	  }
	| {
			readonly kind: "slice-edited" | "epic-edited";
			readonly details: {
				readonly title?: string;
				readonly description?: string;
			};
	  }
	| {
			readonly kind: "item-placed";
			readonly details: ItemPlacedDetails;
	  }
	| {
			readonly kind: "item-placed-in-epic";
			readonly details: ItemPlacedInEpicDetails;
	  };

// The events of a slice's or an epic's history are its own and the placings
// that name it.
export type GroupHistoryEvent = GroupEventBody & {
	readonly at: string;
	readonly actor: ActorAnswer;
};

// A slice or an epic with all a page shows of it.
export type WholeGroup = GroupSummary & {
	readonly description: string;
	readonly history: readonly GroupHistoryEvent[];
};

// A work item, with the slice and the epic it is in, by their numbers.
export type GroupedWorkItem = WholeWorkItem & {
	readonly slice?: number;
	readonly epic?: number;
};
