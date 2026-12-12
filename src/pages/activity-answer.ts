import type { AnswerPlace } from "../record/questions.ts";
import type { BranchAnswer } from "./commit-answer.ts";
import type { NumberAndTitle } from "./group-answer.ts";
import type { ContextAnswer } from "./session-context-pill.ts";
import type { WorkAnswer } from "./work-answer.ts";

// What GET /projects/{project}/activity answers, as the Activity page reads
// it: times are text, and only the fields the page shows are named.

export type UsageTotal = {
	readonly model: string;
	readonly effort?: string;
	readonly inputTokens: number;
	readonly outputTokens: number;
	readonly cacheReadTokens: number;
	readonly cacheCreationTokens: number;
};

export type PricedUsageTotal = UsageTotal & { readonly costUsd: number };

export type RunAnswer = {
	readonly subAgentId?: string;
	readonly subAgentType?: string;
	readonly startedAt: string;
	readonly lastReportAt?: string;
	readonly lastToolRun?: { readonly tool: string; readonly madeAt: string };
	readonly finishedAt?: string;
	readonly startedAgainAt?: string;
	readonly usage: readonly PricedUsageTotal[];
};

export type WorkItemKind = "feature" | "defect" | "task";

export type WorkItemAnswer = {
	readonly id: string;
	readonly kind: WorkItemKind;
	readonly title: string;
};

// The slice and the epic a work item is in now, each absent when it is in
// none.
export type WorkItemPlace = {
	readonly slice?: NumberAndTitle;
	readonly epic?: NumberAndTitle;
};

export type LiveSession = WorkItemPlace & {
	readonly session: {
		readonly number: number;
		readonly name?: string;
		readonly agent: string;
		readonly lastSignOfLife: string;
	};
	readonly runs: readonly RunAnswer[];
	readonly item?: WorkItemAnswer;
	readonly heldSince?: string;
	readonly humanSpokeAt?: string;
	readonly context?: ContextAnswer;
};

export type DeadSession = {
	readonly session: number;
	readonly name?: string;
	readonly lastSignOfLife: string;
	readonly item?: WorkItemAnswer;
};

type SessionEntry = {
	readonly what:
		| "session-took-lead"
		| "session-found-dead"
		| "session-came-back";
};

// What a handoff says was done is in the feed's entry only.
export type HandoffEntry = {
	readonly what: "session-handed-off";
	readonly done?: string;
};

// A work item an entry names, with the title it has now. The feed's entries
// have the title; those of a work item's history have none.
export type NamedWorkItem = {
	readonly item: string;
	readonly itemTitle?: string;
};

type WorkItemEntry = NamedWorkItem & {
	readonly what:
		| "item-created"
		| "defect-filed"
		| "item-claimed"
		| "item-released"
		| "item-finished"
		| "item-archived"
		| "item-restored";
};

// A note's text is in the feed's entry only, not in a work item's history.
export type NoteEntry = NamedWorkItem & {
	readonly what: "note-added";
	readonly text?: string;
};

// A finding's text and who found it are in the feed's entries only. Of the
// three, a fault's alone counts against someone, and a finding for later's
// alone names a work item.
export type FindingEntry = NamedWorkItem & {
	readonly what: "finding-recorded" | "finding-rejected" | "finding-withdrawn";
	readonly text?: string;
	readonly foundBy?: string;
	readonly countsAgainst?: string;
	readonly forLater?: string;
};

// What an edit can change, in the order an edit's changes are named.
export const EDITED_FIELDS = ["title", "description", "kind"] as const;

export type EditedField = (typeof EDITED_FIELDS)[number];

type EditEntry = NamedWorkItem & {
	readonly what: "item-edited";
	readonly changed: readonly EditedField[];
};

type CauseEntry = NamedWorkItem & {
	readonly what: "cause-recorded";
	readonly cause: string;
	readonly causeTitle?: string;
};

// The details of an item-placed event: a work item placed in a slice, moved
// from one, or taken out of one. It has the slice placed in, the slice left,
// or both.
export type ItemPlacedDetails = { readonly item: string } & (
	| {
			readonly slice: number;
			readonly sliceTitle?: string;
			readonly from?: number;
			readonly fromTitle?: string;
	  }
	| { readonly from: number; readonly fromTitle?: string }
);

type ItemPlacedEntry = { readonly what: "item-placed" } & ItemPlacedDetails &
	NamedWorkItem;

// The details of an item-placed-in-epic event: a work item placed in an epic,
// moved from one, or taken out of one. It has the epic placed in, the epic
// left, or both.
export type ItemPlacedInEpicDetails = { readonly item: string } & (
	| {
			readonly epic: number;
			readonly epicTitle?: string;
			readonly from?: number;
			readonly fromTitle?: string;
	  }
	| { readonly from: number; readonly fromTitle?: string }
);

type ItemPlacedInEpicEntry = {
	readonly what: "item-placed-in-epic";
} & ItemPlacedInEpicDetails &
	NamedWorkItem;

type SliceCreatedEntry = {
	readonly what: "slice-created" | "slice-archived" | "slice-restored";
	readonly slice: number;
	// The slice's title now.
	readonly sliceTitle?: string;
};

type SliceEditedEntry = {
	readonly what: "slice-edited";
	readonly slice: number;
	// The slice's title now.
	readonly sliceTitle?: string;
	readonly changed: readonly EditedField[];
};

type SlicesOrderedEntry = {
	readonly what: "slices-ordered";
};

// Never empty: the empty order adds no event.
type OrderSetEntry = {
	readonly what: "order-set";
	readonly items: readonly string[];
};

type EpicCreatedEntry = {
	readonly what: "epic-created" | "epic-archived" | "epic-restored";
	readonly epic: number;
	// The epic's title now.
	readonly epicTitle?: string;
};

type EpicEditedEntry = {
	readonly what: "epic-edited";
	readonly epic: number;
	// The epic's title now.
	readonly epicTitle?: string;
	readonly changed: readonly EditedField[];
};

type SubAgentStartedEntry = {
	readonly what: "sub-agent-started";
	readonly subAgentType?: string;
};

export type SubAgentFinishedEntry = {
	readonly what: "sub-agent-finished";
	readonly subAgentType: string;
	// When its start is known.
	readonly startedAt?: string;
};

// A turn of a project's switch of Telegram.
type TelegramSwitchedEntry = {
	readonly what: "telegram-switched";
	readonly on: boolean;
};

// Findings put under kinds of fault: how many, and under how many kinds. It
// names no work item.
export type FindingsSortedEntry = {
	readonly what: "findings-sorted";
	readonly findingCount: number;
	readonly kindCount: number;
};

// A suggestion made by a retrospective, with its whole text. It names no
// work item.
export type SuggestionMadeEntry = {
	readonly what: "suggestion-made";
	readonly suggestion: number;
	readonly text: string;
};

// A suggestion's state set: into effect with the commit that put it there,
// or helped or withdrawn with why. It names no work item.
export type SuggestionStateSetEntry = {
	readonly what: "suggestion-state-set";
	readonly suggestion: number;
} & (
	| { readonly state: "in-effect"; readonly commit: string }
	| { readonly state: "helped" | "withdrawn"; readonly why: string }
);

// A clone made known, with its main folder. It names no work item.
export type CloneLocatedEntry = {
	readonly what: "clone-located";
	readonly folder: string;
};

// A worktree made, brought up to date or removed, by its name, with how its
// steps went and where the change was asked, when the event has them. It
// names no work item.
export type WorktreeEntry = {
	readonly what:
		| "worktree-made"
		| "worktree-brought-up-to-date"
		| "worktree-removed";
	readonly worktree: string;
	readonly steps?: "none" | "ran" | "failed";
	readonly where?: "page" | "terminal";
};

// A message a session told the human, with its whole text, and the work item
// its session held, when it held one.
export type MessageEntry = {
	readonly what: "message-sent";
	readonly messageNumber: number;
	readonly item?: string;
	readonly itemTitle?: string;
	readonly text: string;
};

// A kind of fault made, with its name. Only a retrospective's history has it,
// never the feed.
export type KindCreatedEntry = {
	readonly what: "kind-created";
	readonly name: string;
};

// An entry with no session was made by an API caller, and one of a session
// with no name has none. The feed's entries of a work item have the slice and
// the epic it is in now; those of a work item's history have neither.
export type FeedEntry = {
	readonly at: string;
	readonly session?: number;
	readonly sessionName?: string;
	readonly itemSlice?: NumberAndTitle;
	readonly itemEpic?: NumberAndTitle;
} & (
	| SessionEntry
	| HandoffEntry
	| WorkItemEntry
	| NoteEntry
	| FindingEntry
	| EditEntry
	| CauseEntry
	| ItemPlacedEntry
	| ItemPlacedInEpicEntry
	| SliceCreatedEntry
	| SliceEditedEntry
	| SlicesOrderedEntry
	| OrderSetEntry
	| EpicCreatedEntry
	| EpicEditedEntry
	| SubAgentStartedEntry
	| SubAgentFinishedEntry
	| TelegramSwitchedEntry
	| FindingsSortedEntry
	| SuggestionMadeEntry
	| SuggestionStateSetEntry
	| KindCreatedEntry
	| CloneLocatedEntry
	| WorktreeEntry
	| MessageEntry
);

// A commit's session is the one that held a work item it names, not who told
// the portal. A commit with none was made by its author.
export type CommitRecordedEntry = {
	readonly at: string;
	readonly what: "commit-recorded";
	readonly commit: string;
	readonly message: string;
	readonly author: string;
	readonly branch?: BranchAnswer;
	readonly session?: number;
	readonly sessionName?: string;
	readonly namesNoWorkItem?: true;
	// The ids its message names that are work items of the project now.
	readonly items?: readonly string[];
	// The address of its page on GitHub, when it has one now.
	readonly web?: string;
};

// The commits that one state brought and that arrived pushed, as one entry.
export type CommitsArrivedPushedEntry = {
	readonly at: string;
	readonly what: "commits-arrived-pushed";
	readonly count: number;
};

export type PushRecordedEntry = {
	readonly at: string;
	readonly what: "push-recorded";
	readonly count: number;
	readonly branches: readonly BranchAnswer[];
};

// The entries of commits and pushes, which no work item's history has.
export type RepositoryEntry =
	| CommitRecordedEntry
	| CommitsArrivedPushedEntry
	| PushRecordedEntry;

// A Record, so that a kind left out is an error of the types.
const REPOSITORY_KINDS: Readonly<Record<RepositoryEntry["what"], true>> = {
	"commit-recorded": true,
	"commits-arrived-pushed": true,
	"push-recorded": true,
};

// A question asked, with its whole text. It names no work item, though its
// session may hold one.
export type QuestionAskedEntry = {
	readonly at: string;
	readonly what: "question-asked";
	readonly session: number;
	readonly sessionName?: string;
	readonly question: number;
	readonly text: string;
};

// An answer, whole, and where it was given. Its session is the one that
// asked, though an answer on Telegram or on the page was given by none.
export type QuestionAnsweredEntry = {
	readonly at: string;
	readonly what: "question-answered";
	readonly session: number;
	readonly sessionName?: string;
	readonly question: number;
	readonly answer: string;
	readonly where: AnswerPlace;
};

// The entries of questions, which no work item's history has.
export type QuestionEntry = QuestionAskedEntry | QuestionAnsweredEntry;

// A Record, so that a kind left out is an error of the types.
const QUESTION_KINDS: Readonly<Record<QuestionEntry["what"], true>> = {
	"question-asked": true,
	"question-answered": true,
};

export type ActivityEntry = FeedEntry | RepositoryEntry | QuestionEntry;

export function isRepositoryEntry(
	entry: ActivityEntry,
): entry is RepositoryEntry {
	return Object.hasOwn(REPOSITORY_KINDS, entry.what);
}

export function isQuestionEntry(entry: ActivityEntry): entry is QuestionEntry {
	return Object.hasOwn(QUESTION_KINDS, entry.what);
}

// Where Telegram stands for the project. The bot's user name, without the
// "@", only when the portal is connected. Since when the switch is on, only
// while it is on. Since when the project's tries do not reach Telegram, only
// while it is connected and on.
export type TelegramAnswer = {
	readonly on: boolean;
	readonly onSince?: string;
	readonly notReachedSince?: string;
} & (
	| { readonly connected: true; readonly bot: string }
	| { readonly connected: false }
);

// A question that waits for the human's answer, with the id and the title of
// its work item when it has one.
export type WaitingQuestionAnswer = {
	readonly number: number;
	readonly session: number;
	readonly sessionName?: string;
	readonly item?: string;
	readonly itemTitle?: string;
	readonly text: string;
	readonly options: readonly string[];
	readonly askedAt: string;
};

export type ActivityAnswer = {
	readonly asOf: string;
	readonly telegram: TelegramAnswer;
	readonly sessions: readonly LiveSession[];
	readonly deadSessions: readonly DeadSession[];
	readonly feed: readonly ActivityEntry[];
	readonly work: WorkAnswer;
	// The one that waited longest first.
	readonly questions: readonly WaitingQuestionAnswer[];
};
