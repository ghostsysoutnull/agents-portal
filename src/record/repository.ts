import {
	BranchReach,
	type CommitState,
	commitStateOn,
} from "./branch-reach.ts";
import { branchKey, byBranchOrder } from "./branches.ts";
import type {
	Branch,
	BranchMovedDetails,
	BranchNamed,
	CommitRecordedDetails,
	RecordedEvent,
	RemoteRecordedDetails,
} from "./event.ts";
import { compareTimes } from "./is-before.ts";
import { type Remote, Remotes } from "./remotes.ts";

export type Commit = {
	readonly id: string;
	readonly message: string;
	readonly author: string;
	readonly at: Temporal.Instant;
	readonly branch?: BranchNamed;
	readonly names: readonly string[];
	readonly state: CommitState;
	// The address of the commit's page on GitHub, when it has one.
	readonly web?: string;
};

// The commits that are not pushed, each counted once, and so many under each
// branch of the clone that has any, in the order of their names.
export type CommitsNotPushed = {
	readonly count: number;
	readonly branches: readonly {
		readonly name: string;
		readonly count: number;
	}[];
};

// The commits a project's events have recorded, and where its branches and
// its remotes stand now.
export class Repository {
	readonly #commits = new Map<string, CommitRecordedDetails>();
	readonly #branches = new Map<string, Branch>();
	readonly #everPushed = new Set<string>();
	readonly #remotes = new Remotes();
	#remotesReach: BranchReach | undefined;

	constructor(events: readonly RecordedEvent[]) {
		for (const event of events) {
			this.#apply(event);
		}
	}

	has(commit: string): boolean {
		return this.#commits.has(commit);
	}

	// Empty for a commit the portal does not have.
	getParents(commit: string): readonly string[] {
		return this.#commits.get(commit)?.parents ?? [];
	}

	standsAt(branch: Branch): boolean {
		return this.#branches.get(branchKey(branch))?.tip === branch.tip;
	}

	// In the order the branches are answered.
	getBranches(): Branch[] {
		return [...this.#branches.values()].sort(byBranchOrder);
	}

	// In the order of their names.
	getRemotes(): Remote[] {
		return this.#remotes.getAll();
	}

	// The remote-recorded events' details that the remotes given add.
	getRemoteChangesTo(stated: readonly Remote[]): RemoteRecordedDetails[] {
		return this.#remotes.getChangesTo(stated);
	}

	// By their time, and where two have one time, by the order they were
	// recorded.
	getCommitsOldestFirst(): Commit[] {
		const reach = this.#reach();
		return [...this.#commits.values()]
			.map((details) => this.#toCommit(details, reach))
			.sort((first, second) => compareTimes(first.at, second.at));
	}

	// The branches with the commit are looked up once, for its state and its
	// web address.
	#toCommit(details: CommitRecordedDetails, reach: BranchReach): Commit {
		const branches = reach.getBranchesWith(details.commit);
		const web = this.#remotes.findCommitWeb(details.commit, branches);
		return {
			...toCommit(details, commitStateOn(branches)),
			...(web === undefined ? {} : { web }),
		};
	}

	// The address of the commit's page on GitHub, absent when it has none.
	// Only the branches of the remotes the portal has are walked, once for all
	// the questions, so with no remote nothing is.
	findCommitWeb(commit: string): string | undefined {
		this.#remotesReach ??= new BranchReach(
			this.getBranches().filter((branch) => this.#remotes.has(branch.remote)),
			(parent) => this.getParents(parent),
		);
		const branches = this.#remotesReach.getBranchesWith(commit);
		return this.#remotes.findCommitWeb(commit, branches);
	}

	// The commits not pushed that neither arrived pushed nor were in a push, in
	// the order they were recorded.
	getCommitsAwaitingFirstPush(): string[] {
		const reach = this.#reach();
		return [...this.#commits.keys()].filter(
			(commit) =>
				!this.#everPushed.has(commit) &&
				reach.getState(commit) === "not-pushed",
		);
	}

	// Absent while the portal has no commit of the project. A commit that is
	// not pushed is had by branches of the clone alone.
	findCommitsNotPushed(): CommitsNotPushed | undefined {
		if (this.#commits.size === 0) {
			return undefined;
		}
		const reach = this.#reach();
		const notPushed = [...this.#commits.keys()].filter(
			(commit) => reach.getState(commit) === "not-pushed",
		);
		const branches = countedByName(
			notPushed.flatMap((commit) => reach.getBranchesWith(commit)),
		);
		return { count: notPushed.length, branches };
	}

	#reach(): BranchReach {
		return new BranchReach(this.getBranches(), (commit) =>
			this.getParents(commit),
		);
	}

	#apply(event: RecordedEvent): void {
		if (event.kind === "commit-recorded") {
			this.#recordCommit(event.details);
		} else if (event.kind === "branch-moved") {
			this.#moveBranch(event.details);
		} else if (event.kind === "push-recorded") {
			for (const commit of event.details.commits) {
				this.#everPushed.add(commit);
			}
		} else if (event.kind === "remote-recorded") {
			this.#remotes.record(event.details);
		}
	}

	#recordCommit(details: CommitRecordedDetails): void {
		this.#commits.set(details.commit, details);
		if (details.arrivedPushed) {
			this.#everPushed.add(details.commit);
		}
	}

	#moveBranch({ tip, ...named }: BranchMovedDetails): void {
		if (tip === undefined) {
			this.#branches.delete(branchKey(named));
		} else {
			this.#branches.set(branchKey(named), { ...named, tip });
		}
	}
}

function toCommit(details: CommitRecordedDetails, state: CommitState): Commit {
	const { commit, message, author, at, branch, names } = details;
	return {
		id: commit,
		message,
		author,
		at: Temporal.Instant.from(at),
		...(branch === undefined ? {} : { branch }),
		names,
		state,
	};
}

// How many times each branch is given, in the order of their names.
function countedByName(branches: readonly Branch[]) {
	const counts = new Map<string, number>();
	for (const { name } of branches) {
		counts.set(name, (counts.get(name) ?? 0) + 1);
	}
	return [...counts]
		.map(([name, count]) => ({ name, count }))
		.sort(byBranchOrder);
}
