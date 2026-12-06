import type {
	GroupedWorkItem,
	NumberAndTitle,
	WholeGroup,
} from "./group-answer.ts";

// What GET /projects/{project}/epics/{epic} answers, as the Epic page reads
// it: times are text, and only the fields the page shows are named.
export type EpicAnswer = {
	readonly asOf: string;
	readonly epic: WholeGroup;
	// In the order of their numbers.
	readonly items: readonly GroupedWorkItem[];
	// The slices its work items are in, in the slices' order.
	readonly slices: readonly NumberAndTitle[];
};
