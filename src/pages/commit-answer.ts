// What the answers hold of commits and branches, as the pages read them:
// times are text, and only the fields the pages show are named.

// A branch of a remote has its remote; a branch of the clone has none.
export type BranchAnswer = {
	readonly name: string;
	readonly remote?: string;
};

export type CommitState = "pushed" | "not-pushed" | "on-no-branch";

// A commit that names a work item, as the work item address answers it. Its
// time is the one git gives it. It has no branch when no branch had it, and
// no session when no claim covers it, and no web when it has no page on
// GitHub.
export type CommitAnswer = {
	readonly id: string;
	readonly message: string;
	readonly author: string;
	readonly at: string;
	readonly branch?: BranchAnswer;
	readonly session?: number;
	readonly sessionName?: string;
	readonly state: CommitState;
	readonly web?: string;
};
