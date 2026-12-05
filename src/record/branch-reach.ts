import type { Branch } from "./event.ts";

export type CommitState = "pushed" | "not-pushed" | "on-no-branch";

// The parents of a commit the portal has, or is being brought.
export type ParentsOf = (commit: string) => readonly string[];

// Which branches have which commits: a branch has the commit at its tip and
// every commit reached from it by going from commit to parent.
export class BranchReach {
	readonly #reached: ReadonlyArray<readonly [Branch, ReadonlySet<string>]>;

	constructor(branches: readonly Branch[], parentsOf: ParentsOf) {
		this.#reached = branches.map((branch) => [
			branch,
			reachedFrom(branch.tip, parentsOf),
		]);
	}

	// In the order the branches were given.
	findFirstBranchWith(commit: string): Branch | undefined {
		return this.#reached.find(([, commits]) => commits.has(commit))?.[0];
	}

	getState(commit: string): CommitState {
		if (this.#anyBranchHas(commit, (branch) => branch.remote !== undefined)) {
			return "pushed";
		}
		if (this.#anyBranchHas(commit, (branch) => branch.remote === undefined)) {
			return "not-pushed";
		}
		return "on-no-branch";
	}

	#anyBranchHas(
		commit: string,
		isOfKind: (branch: Branch) => boolean,
	): boolean {
		return this.#reached.some(
			([branch, commits]) => isOfKind(branch) && commits.has(commit),
		);
	}
}

function reachedFrom(tip: string, parentsOf: ParentsOf): Set<string> {
	const reached = new Set<string>();
	const toVisit = [tip];
	for (
		let commit = toVisit.pop();
		commit !== undefined;
		commit = toVisit.pop()
	) {
		if (!reached.has(commit)) {
			reached.add(commit);
			toVisit.push(...parentsOf(commit));
		}
	}
	return reached;
}
