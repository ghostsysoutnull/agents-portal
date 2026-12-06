import { EPIC_KIND } from "./epics.ts";
import { SLICE_KIND } from "./slices.ts";
import type { TitledKind } from "./titled-things.ts";

// One way a work item is grouped, by its slice or by its epic: the field of
// the work item that holds it, and the kind of thing it is in.
export type Grouping = {
	readonly field: "slice" | "epic";
	readonly kind: TitledKind;
};

export const BY_SLICE: Grouping = { field: "slice", kind: SLICE_KIND };
export const BY_EPIC: Grouping = { field: "epic", kind: EPIC_KIND };
export const GROUPINGS: readonly Grouping[] = [BY_SLICE, BY_EPIC];

// A work item placed by one grouping in the thing of that number, or taken out
// of the one it is in when the number is absent.
export type GroupPlacing = {
	readonly grouping: Grouping;
	readonly item: string;
	readonly into?: number;
	readonly from?: number;
};
