import type {
	GroupedWorkItem,
	GroupSummary,
	NumberAndTitle,
	WholeGroup,
} from "./group-answer.ts";

// What GET /projects/{project}/slices/{slice} answers, as the Slice page reads
// it: times are text, and only the fields the page shows are named.
export type SliceAnswer = {
	readonly asOf: string;
	readonly slice: WholeGroup;
	// In the order of their numbers.
	readonly items: readonly GroupedWorkItem[];
	// The epics its work items are in, in the order of their numbers.
	readonly epics: readonly NumberAndTitle[];
};

// What GET /projects/{project}/slices answers, as the Slice page reads it:
// every slice of the project, in the slices' own order.
export type SlicesAnswer = {
	readonly slices: readonly GroupSummary[];
};
