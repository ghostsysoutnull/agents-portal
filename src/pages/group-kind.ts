import type { GroupField } from "../record/groupings.ts";
import { epicPath, slicePath } from "./project-paths.ts";

// What tells a slice from an epic on the pages: the field of a work item that
// holds its number, the word that names one, the word that starts a heading,
// and the path of its page.
export type GroupKind = {
	readonly field: GroupField;
	readonly word: string;
	readonly heading: string;
	readonly pathOf: (project: string, number: number | string) => string;
};

export const SLICE: GroupKind = {
	field: "slice",
	word: "slice",
	heading: "Slice",
	pathOf: slicePath,
};

export const EPIC: GroupKind = {
	field: "epic",
	word: "epic",
	heading: "Epic",
	pathOf: epicPath,
};
