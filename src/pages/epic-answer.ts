import type {
	GroupedWorkItem,
	GroupSummary,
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
	// The slices its work items are in, in the slices' order, and the archived
	// after them in the order of their numbers.
	readonly slices: readonly NumberAndTitle[];
	// The web address of the project's repository on GitHub, absent while
	// the portal has no remote of the project.
	readonly repositoryWeb?: string;
};

// What GET /projects/{project}/epics answers, as the Epic page reads it: every
// epic of the project that is not archived, in the order of their numbers.
export type EpicsAnswer = {
	readonly epics: readonly GroupSummary[];
};
