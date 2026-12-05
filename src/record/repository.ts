import { BranchReach, type CommitState } from "./branch-reach.ts";
import { branchKey, byBranchOrder } from "./branches.ts";
import type {
	Branch,
	BranchMovedDetails,
	BranchNamed,
	CommitRecordedDetails,
	RecordedEvent,
} from "./event.ts";

export type Commit = {
	readonly id: string;
	readonly message: string;
	readonly author: string;
	readonly at: Temporal.Instant;
	readonly branch?: BranchNamed;
	readonly names: readonly string[];
	readonly state: CommitState;
};

// The commits a project's events have recorded, and where its branches stand
// now.
export class Repository {
	readonly #commits = new Map<string, CommitRecordedDetails>();
	readonly #branches = new Map<string, Branch>();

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

	// By their time, and where two have one time, by the order they were
	// recorded.
	getCommitsOldestFirst(): Commit[] {
		const reach = new BranchReach(this.getBranches(), (commit) =>
			this.getParents(commit),
		);
		return [...this.#commits.values()]
			.map((details) => toCommit(details, reach.getState(details.commit)))
			.sort((first, second) => Temporal.Instant.compare(first.at, second.at));
	}

	#apply(event: RecordedEvent): void {
		if (event.kind === "commit-recorded") {
			this.#commits.set(event.details.commit, event.details);
		} else if (event.kind === "branch-moved") {
			this.#moveBranch(event.details);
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
