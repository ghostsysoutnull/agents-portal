import type { ItemPlacedDetails } from "./activity-answer.ts";
import type { ActorAnswer, WholeWorkItem } from "./item-answer.ts";

// What GET /projects/{project}/slices/{slice} answers, as the Slice page reads
// it, and how a project's answer holds a slice: times are text, and only the
// fields the pages show are named.

export type SliceState = "open" | "under-way" | "to-be-checked";

export type SliceCounts = {
	readonly open: number;
	readonly started: number;
	readonly done: number;
};

// A slice as a project's answer lists it, without its description.
export type SliceSummary = {
	readonly number: number;
	readonly title: string;
	readonly state: SliceState;
	readonly counts: SliceCounts;
};

type SliceEventBody =
	| {
			readonly kind: "slice-created";
			readonly details: { readonly slice: number };
	  }
	| {
			readonly kind: "slice-edited";
			readonly details: {
				readonly slice: number;
				readonly title?: string;
				readonly description?: string;
			};
	  }
	| {
			readonly kind: "item-placed";
			readonly details: ItemPlacedDetails;
	  };

// The events of a slice's history are its own and the placings that name it.
export type SliceHistoryEvent = SliceEventBody & {
	readonly at: string;
	readonly actor: ActorAnswer;
};

export type SliceAnswer = {
	readonly asOf: string;
	readonly slice: SliceSummary & {
		readonly description: string;
		readonly history: readonly SliceHistoryEvent[];
	};
	// In the order of their numbers.
	readonly items: readonly WholeWorkItem[];
};
