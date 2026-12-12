export type Actor =
	| { readonly kind: "session"; readonly session: number }
	| { readonly kind: "api" };

// In the order the kinds are shown.
export const WORK_ITEM_KINDS = ["feature", "defect", "task"] as const;

export type WorkItemKind = (typeof WORK_ITEM_KINDS)[number];

// What an edit can change, in the order an edit's changes are named.
export const EDITABLE_FIELDS = ["title", "description", "kind"] as const;

export type EditableField = (typeof EDITABLE_FIELDS)[number];

export type EditableValues = {
	readonly title: string;
	readonly description: string;
	readonly kind: WorkItemKind;
};

// Of the editable values, those that differ from the ones the work item had.
export type ItemEditedDetails = {
	readonly item: string;
} & Partial<EditableValues>;

// What an edit of a slice or of an epic can change, in the order its changes
// are named.
export const TITLE_AND_DESCRIPTION_FIELDS = ["title", "description"] as const;

export type TitleAndDescription = {
	readonly title: string;
	readonly description: string;
};

// Of a slice's values, those that differ from the ones the slice had.
export type SliceEditedDetails = {
	readonly slice: number;
} & Partial<TitleAndDescription>;

// Of an epic's values, those that differ from the ones the epic had.
export type EpicEditedDetails = {
	readonly epic: number;
} & Partial<TitleAndDescription>;

// The slice the work item is placed in, absent when it is taken out, and the
// one it was in, absent when it was in none.
export type ItemPlacedDetails = {
	readonly item: string;
	readonly slice?: number;
	readonly from?: number;
};

// The epic the work item is placed in, absent when it is taken out, and the
// one it was in, absent when it was in none.
export type ItemPlacedInEpicDetails = {
	readonly item: string;
	readonly epic?: number;
	readonly from?: number;
};

export type EventBody =
	| {
			readonly kind: "project-created";
			readonly details: { readonly name: string };
	  }
	| {
			readonly kind: "session-started";
			readonly details: {
				readonly agent: string;
				readonly claudeCodeSessionId?: string;
				readonly folder?: string;
			};
	  }
	| {
			readonly kind: "session-seen";
			readonly details: Record<string, never>;
	  }
	| {
			readonly kind: "item-created";
			readonly details: {
				readonly item: string;
				readonly kind: WorkItemKind;
				readonly title: string;
				readonly description: string;
			};
	  }
	| {
			readonly kind: "item-claimed";
			readonly details: { readonly item: string };
	  }
	| {
			readonly kind: "session-named";
			readonly details: { readonly name: string };
	  }
	| {
			readonly kind: "item-released";
			readonly details: { readonly item: string };
	  }
	| {
			readonly kind: "item-finished";
			readonly details: { readonly item: string };
	  }
	| {
			readonly kind: "item-edited";
			readonly details: ItemEditedDetails;
	  }
	| {
			readonly kind: "item-placed";
			readonly details: ItemPlacedDetails;
	  }
	| {
			readonly kind: "item-placed-in-epic";
			readonly details: ItemPlacedInEpicDetails;
	  }
	| {
			readonly kind: "cause-recorded";
			readonly details: { readonly item: string; readonly cause: string };
	  }
	| {
			readonly kind: "item-archived";
			readonly details: { readonly item: string };
	  }
	| {
			readonly kind: "item-restored";
			readonly details: { readonly item: string };
	  }
	| {
			readonly kind: "note-added";
			readonly details: { readonly item: string; readonly text: string };
	  }
	| {
			readonly kind: "order-set";
			readonly details: { readonly items: readonly string[] };
	  }
	| {
			readonly kind: "finding-recorded";
			readonly details: FindingRecordedDetails;
	  }
	| {
			readonly kind: "finding-rejected";
			readonly details: FindingNamed;
	  }
	| {
			readonly kind: "finding-withdrawn";
			readonly details: FindingNamed;
	  }
	| {
			readonly kind: "slice-created";
			readonly details: { readonly slice: number } & TitleAndDescription;
	  }
	| {
			readonly kind: "slice-edited";
			readonly details: SliceEditedDetails;
	  }
	| {
			readonly kind: "slices-ordered";
			readonly details: { readonly slices: readonly number[] };
	  }
	| {
			readonly kind: "slice-archived";
			readonly details: { readonly slice: number };
	  }
	| {
			readonly kind: "slice-restored";
			readonly details: { readonly slice: number };
	  }
	| {
			readonly kind: "epic-created";
			readonly details: { readonly epic: number } & TitleAndDescription;
	  }
	| {
			readonly kind: "epic-edited";
			readonly details: EpicEditedDetails;
	  }
	| {
			readonly kind: "epic-archived";
			readonly details: { readonly epic: number };
	  }
	| {
			readonly kind: "epic-restored";
			readonly details: { readonly epic: number };
	  }
	| {
			readonly kind: "handoff-started";
			readonly details: Record<string, never>;
	  }
	| {
			readonly kind: "handoff-recorded";
			readonly details: {
				readonly done: string;
				readonly left: string;
				readonly learned: string;
			};
	  }
	| {
			readonly kind: "model-request-reported";
			readonly details: ModelRequestDetails;
	  }
	| {
			readonly kind: "tool-run-reported";
			readonly details: ToolRunDetails;
	  }
	| {
			readonly kind: "sub-agent-finished";
			readonly details: SubAgentFinishedDetails;
	  }
	| {
			readonly kind: "prompt-reported";
			readonly details: PromptDetails;
	  }
	| {
			readonly kind: "context-reported";
			readonly details: ContextReportedDetails;
	  }
	| {
			readonly kind: "tool-call-measured";
			readonly details: ToolCallDetails;
	  }
	| {
			readonly kind: "commit-recorded";
			readonly details: CommitRecordedDetails;
	  }
	| {
			readonly kind: "branch-moved";
			readonly details: BranchMovedDetails;
	  }
	| {
			readonly kind: "push-recorded";
			readonly details: PushRecordedDetails;
	  }
	| {
			readonly kind: "remote-recorded";
			readonly details: RemoteRecordedDetails;
	  }
	| {
			readonly kind: "telegram-switched";
			readonly details: { readonly on: boolean };
	  }
	| {
			readonly kind: "retrospective-started";
			readonly details: RetrospectiveStartedDetails;
	  }
	| {
			readonly kind: "kind-created";
			readonly details: KindCreatedDetails;
	  }
	| {
			readonly kind: "findings-sorted";
			readonly details: { readonly findings: readonly FindingUnderKind[] };
	  }
	| {
			readonly kind: "suggestion-made";
			readonly details: SuggestionMadeDetails;
	  }
	| {
			readonly kind: "suggestion-state-set";
			readonly details: SuggestionStateSetDetails;
	  }
	| {
			readonly kind: "question-asked";
			readonly details: QuestionAskedDetails;
	  }
	| {
			readonly kind: "question-answered";
			readonly details: QuestionAnsweredDetails;
	  }
	| {
			readonly kind: "message-sent";
			readonly details: MessageSentDetails;
	  }
	| {
			readonly kind: "clone-located";
			readonly details: { readonly folder: string };
	  }
	| WorktreeChange;

// Where a change of a worktree was asked: on the Worktrees page, or at the
// terminal, as the worktree script reports it.
export type WorktreePlace = "page" | "terminal";

// How the project's own steps went after a worktree was made or brought up to
// date: there were none, they ran, or they failed.
export const STEPS_OUTCOMES = ["none", "ran", "failed"] as const;

export type StepsOutcome = (typeof STEPS_OUTCOMES)[number];

// A worktree by its name, and the branch it is on, which is the name. The
// commits are as the script gives them, the first seven characters or more.
type WorktreeNamed = {
	readonly name: string;
	readonly branch: string;
	readonly where?: WorktreePlace;
};

export type WorktreeMadeDetails = WorktreeNamed & {
	readonly folder: string;
	readonly head: string;
	readonly steps: StepsOutcome;
};

// The commits it was at before and after.
export type WorktreeBroughtUpToDateDetails = WorktreeNamed & {
	readonly from: string;
	readonly to: string;
	readonly steps: StepsOutcome;
};

// The commit it was at before.
export type WorktreeRemovedDetails = WorktreeNamed & { readonly head: string };

export type WorktreeChange =
	| {
			readonly kind: "worktree-made";
			readonly details: WorktreeMadeDetails;
	  }
	| {
			readonly kind: "worktree-brought-up-to-date";
			readonly details: WorktreeBroughtUpToDateDetails;
	  }
	| {
			readonly kind: "worktree-removed";
			readonly details: WorktreeRemovedDetails;
	  };

// A retrospective is named by its number within its project, and has a work
// item of its own.
export type RetrospectiveStartedDetails = {
	readonly retrospective: number;
	readonly item: string;
};

// A kind of fault is named by its number within its project.
export type KindCreatedDetails = {
	readonly kind: number;
	readonly name: string;
	readonly belongs: string;
};

// A suggestion is named by its number within its project. The retrospective
// is the one under way when it was made, and the kind the kind of fault it is
// about.
export type SuggestionMadeDetails = {
	readonly suggestion: number;
	readonly retrospective: number;
	readonly kind: number;
	readonly text: string;
};

// The states a suggestion is set to after it is made.
export const SET_SUGGESTION_STATES = [
	"in-effect",
	"helped",
	"withdrawn",
] as const;

export type SetSuggestionState = (typeof SET_SUGGESTION_STATES)[number];

export type SuggestionState = "made" | SetSuggestionState;

// In effect takes the commit that put it into effect; helped and withdrawn
// take why.
export type SuggestionStateSetDetails = {
	readonly suggestion: number;
	readonly state: SetSuggestionState;
	readonly commit?: string;
	readonly why?: string;
};

// A question is named by its number within its project. The work item is the
// one its session held when it asked, absent when it held none.
export type QuestionAskedDetails = {
	readonly question: number;
	readonly item?: string;
	readonly text: string;
	readonly options: readonly string[];
};

// The work item is the one the session held when it told, absent when it held
// none.
export type MessageSentDetails = {
	readonly message: number;
	readonly item?: string;
	readonly text: string;
};

export type QuestionAnsweredDetails = {
	readonly question: number;
	readonly answer: string;
	readonly where: "terminal" | "telegram" | "page";
};

// A branch is one by its name and its remote together. A branch of the clone
// has no remote.
export type BranchNamed = {
	readonly name: string;
	readonly remote?: string;
};

export type Branch = BranchNamed & { readonly tip: string };

// The commit's own time is `at`, as ISO 8601 text in UTC, in whole seconds.
// The branch is absent when no branch of the state had the commit, and
// arrivedPushed is absent unless a remote's branch had it.
export type CommitRecordedDetails = {
	readonly commit: string;
	readonly parents: readonly string[];
	readonly message: string;
	readonly author: string;
	readonly at: string;
	readonly names: readonly string[];
	readonly branch?: BranchNamed;
	readonly arrivedPushed?: true;
};

// The tip is absent when the branch is gone.
export type BranchMovedDetails = BranchNamed & { readonly tip?: string };

// The commits in the order they were recorded, and the remotes' branches in
// the order the branches are answered.
export type PushRecordedDetails = {
	readonly commits: readonly string[];
	readonly branches: readonly BranchNamed[];
};

// A remote of the clone whose address is on GitHub, with its web address.
// The web address is absent when the remote is gone.
export type RemoteRecordedDetails = {
	readonly remote: string;
	readonly web?: string;
};

// A finding recorded as rejected counts against nobody, so it has no
// countsAgainst: its finding-rejected event is added with it. A finding for
// later counts against nobody too, and names the work item the remark is
// about: its note-added event is added with it.
export type FindingRecordedDetails = {
	readonly item: string;
	readonly foundBy: string;
	readonly text: string;
	readonly countsAgainst?: string;
	readonly forLater?: string;
	readonly foundByRun?: string;
	readonly countsAgainstRun?: string;
};

// A finding is named by its number within its work item.
export type FindingNamed = {
	readonly item: string;
	readonly number: number;
};

// A finding sorted into a kind of fault, named by the kind's number.
export type FindingUnderKind = FindingNamed & { readonly kind: number };

// Each report's details hold when Claude Code made it, as ISO 8601 text in UTC.
type Reported = { readonly madeAt: string };

export type ModelRequestDetails = Reported & {
	readonly model: string;
	readonly effort?: string;
	readonly inputTokens: number;
	readonly outputTokens: number;
	readonly cacheReadTokens: number;
	readonly cacheCreationTokens: number;
	readonly costUsd: number;
	readonly durationMs: number;
	readonly subAgentId?: string;
	readonly subAgentType?: string;
};

export type ToolRunDetails = Reported & {
	readonly tool: string;
	readonly durationMs: number;
	readonly inputBytes: number;
	readonly resultBytes: number;
	readonly subAgentId?: string;
};

export type SubAgentFinishedDetails = Reported & {
	readonly subAgentId: string;
	readonly subAgentType: string;
	readonly model: string;
};

// Whose a prompt is: the human's, or not known, when Claude Code does not send
// its text.
export type PromptFrom = "human" | "unknown";

// Nothing of the prompt's text is kept, not even its length.
export type PromptDetails = Reported & { readonly from: PromptFrom };

// The share of its context a session has used, a whole number of percent, as
// the status line script of the machine sent it.
export type ContextReportedDetails = { readonly share: number };

// The sizes of one call of the portal's own MCP tools, as the portal measured
// it while answering it.
export type ToolCallDetails = {
	readonly tool: string;
	readonly inputBytes: number;
	readonly resultBytes: number;
};

export type NewEvent = EventBody & {
	readonly project: string;
	readonly actor: Actor;
};

export type RecordedEvent = NewEvent & {
	readonly sequence: number;
	readonly at: Temporal.Instant;
};
