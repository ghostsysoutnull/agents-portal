import type { WorkItemKind } from "./activity-answer.ts";
import type { WorkItemStatus } from "./item-answer.ts";

// What GET /projects/{project}/search answers, as the Project page reads it.

export type WorkItemMatch = {
	readonly item: string;
	readonly kind: WorkItemKind;
	readonly status: WorkItemStatus;
	readonly title: string;
	readonly where: "title" | "description" | "note";
	readonly line: string;
};

export type HandoffMatch = {
	readonly session: number;
	readonly sessionName?: string;
	readonly at: string;
	readonly where: "done" | "left" | "learned";
	readonly line: string;
};

export type SearchAnswer = {
	readonly matches: readonly (WorkItemMatch | HandoffMatch)[];
	readonly notShown: number;
};
