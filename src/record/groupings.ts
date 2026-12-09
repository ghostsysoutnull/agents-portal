import { EPIC_RECORDING } from "./epics.ts";
import type { GroupRecording } from "./groups.ts";
import { SLICE_RECORDING } from "./slices.ts";

// The field of a work item that holds the group it is in: its slice or its epic.
export type GroupField = "slice" | "epic";

// One way a work item is grouped, by its slice or by its epic: the field of
// the work item that holds it, and how the groups of that field are recorded.
export type Grouping = {
	readonly field: GroupField;
	readonly recording: GroupRecording;
};

export const BY_SLICE: Grouping = {
	field: "slice",
	recording: SLICE_RECORDING,
};
export const BY_EPIC: Grouping = { field: "epic", recording: EPIC_RECORDING };
export const GROUPINGS: readonly Grouping[] = [BY_SLICE, BY_EPIC];

// A work item placed by one grouping in the group of that number, or taken out
// of the one it is in when the number is absent.
export type GroupPlacing = {
	readonly grouping: Grouping;
	readonly item: string;
	readonly into?: number;
	readonly from?: number;
};
