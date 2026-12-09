import type {
	ItemPlacedDetails,
	ItemPlacedInEpicDetails,
	PricedUsageTotal,
	RunAnswer,
	WorkItemAnswer,
} from "./activity-answer.ts";
import type { CommitAnswer } from "./commit-answer.ts";
import type { NumberAndTitle } from "./group-answer.ts";

// What GET /projects/{project}/items/{item} answers, as the Item page reads
// it: times are text, and only the fields the page shows are named.

// The slice or the epic a work item is in, with `archived` when it is.
export type ItemGroup = NumberAndTitle & { readonly archived?: true };

// A session's name is absent when it has none.
export type ActorAnswer =
	| {
			readonly kind: "session";
			readonly session: number;
			readonly sessionName?: string;
	  }
	| { readonly kind: "api" };

export type WorkItemStatus = "open" | "started" | "done" | "archived";

export type WholeWorkItem = WorkItemAnswer & {
	readonly description: string;
	readonly status: WorkItemStatus;
};

export type NoteAnswer = {
	readonly at: string;
	readonly actor: ActorAnswer;
	readonly text: string;
};

// A side has its model fields only when it has a model. Mixed is there only
// as true.
export type FindingAnswer = {
	readonly number: number;
	readonly at: string;
	readonly actor: ActorAnswer;
	readonly foundBy: string;
	readonly text: string;
	readonly countsAgainst?: string;
	readonly rejected?: true;
	readonly forLater?: string;
	readonly foundByModel?: string;
	readonly foundByEffort?: string;
	readonly foundByMixed?: true;
	readonly countsAgainstModel?: string;
	readonly countsAgainstEffort?: string;
	readonly countsAgainstMixed?: true;
};

export type ReworkAnswer = {
	readonly usage: readonly PricedUsageTotal[];
	readonly workingMs: number;
};

// A claim still held has no end.
export type ClaimAnswer = {
	readonly session: number;
	readonly sessionName?: string;
	readonly beganAt: string;
	readonly endedAt?: string;
};

type ItemEventBody =
	| {
			readonly kind: "item-created";
			readonly details: { readonly item: string; readonly kind: string };
	  }
	| {
			readonly kind:
				| "item-claimed"
				| "item-released"
				| "item-finished"
				| "item-archived"
				| "item-restored"
				| "note-added"
				| "finding-rejected"
				| "finding-withdrawn";
			readonly details: { readonly item: string };
	  }
	| {
			readonly kind: "finding-recorded";
			readonly details: {
				readonly item: string;
				readonly countsAgainst?: string;
				readonly forLater?: string;
			};
	  }
	| {
			readonly kind: "item-edited";
			readonly details: {
				readonly item: string;
				readonly title?: string;
				readonly description?: string;
				readonly kind?: string;
			};
	  }
	| {
			readonly kind: "cause-recorded";
			readonly details: { readonly item: string; readonly cause: string };
	  }
	| {
			readonly kind: "item-placed";
			readonly details: ItemPlacedDetails;
	  }
	| {
			readonly kind: "item-placed-in-epic";
			readonly details: ItemPlacedInEpicDetails;
	  };

// The events of a work item's history are those that name it, as the item or
// as a defect's cause.
export type HistoryEvent = ItemEventBody & {
	readonly at: string;
	readonly actor: ActorAnswer;
};

export type RunOnWorkItem = Omit<RunAnswer, "usage"> & {
	readonly session: number;
	readonly usage: readonly PricedUsageTotal[];
	readonly workingMs: number;
};

export type WorkItemTimeAnswer = {
	readonly workingMs: number;
	readonly waitingMs: number;
	readonly elapsedMs?: number;
	readonly livedMs?: number;
};

export type ItemAnswer = {
	readonly asOf: string;
	readonly item: WholeWorkItem;
	readonly notes: readonly NoteAnswer[];
	readonly findings: readonly FindingAnswer[];
	readonly rework: ReworkAnswer;
	readonly claims: readonly ClaimAnswer[];
	readonly history: readonly HistoryEvent[];
	readonly defectsCaused: readonly WholeWorkItem[];
	readonly runs: readonly RunOnWorkItem[];
	readonly time: WorkItemTimeAnswer;
	// The commits that name it, oldest first.
	readonly commits: readonly CommitAnswer[];
	readonly cause?: WholeWorkItem;
	// Absent for a work item in no slice.
	readonly slice?: ItemGroup;
	// Absent for a work item in no epic.
	readonly epic?: ItemGroup;
	// The number of the retrospective whose work item it is, absent for any
	// other work item.
	readonly retrospective?: number;
	// The web address of the project's repository on GitHub, absent while
	// the portal has no remote of the project.
	readonly repositoryWeb?: string;
};
