import type { WorkItemKind } from "./activity-answer.ts";

// What GET /projects/{project}/worktrees answers, as the Worktrees page reads
// it: times are text, none is null, and only the fields the page shows are
// named.

export type SessionAtWorkAnswer = {
	readonly number: number;
	readonly name?: string;
	readonly item?: {
		readonly id: string;
		readonly kind: WorkItemKind;
		readonly title: string;
	};
};

export type WorktreeAnswer = {
	readonly folder: string;
	readonly name: string | null;
	readonly main: boolean;
	readonly gone: boolean;
	readonly branch: string | null;
	readonly head: string | null;
	readonly behind: number | null;
	readonly notPushed: number | null;
	readonly notCommitted: number | null;
	readonly ignored: readonly string[] | null;
	readonly ignoredCount: number | null;
	readonly upToDateRefusal: string | null;
	readonly removeRefusal: string | null;
	readonly canBeRemoved: boolean;
	readonly sessions: readonly SessionAtWorkAnswer[];
	readonly lastWorked: string | null;
	readonly startCommand?: string;
};

export type ListedCloneAnswer = {
	readonly folder: string;
	readonly mainBranch: string | null;
	readonly lastFetch: string | null;
	readonly changing: boolean;
};

// The clone as the portal knows it: none, gone, not read, or listed.
export type CloneAnswer =
	| { readonly clone: null }
	| { readonly clone: { readonly folder: string; readonly gone: true } }
	| { readonly clone: { readonly folder: string; readonly failure: string } }
	| {
			readonly clone: ListedCloneAnswer;
			readonly worktrees: readonly WorktreeAnswer[];
	  };

export type WorktreesAnswer = CloneAnswer & {
	readonly asOf: string;
	readonly command: string;
};
