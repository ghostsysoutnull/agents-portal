import type { Branch } from "./event.ts";

export type CommitState = "pushed" | "not-pushed" | "on-no-branch";

// The parents of a commit the portal has, or is being brought.
export type ParentsOf = (commit: string) => readonly string[];

type Reached = ReadonlyArray<readonly [Branch, ReadonlySet<string>]>;

// Which branches have which commits: a branch has the commit at its tip and
// every commit reached from it by going from commit to parent. The walk from
// every branch's tip is made at the first question, since it costs.
export class BranchReach {
	readonly #branches: readonly Branch[];
	readonly #parentsOf: ParentsOf;
	#reached: Reached | undefined;

	constructor(branches: readonly Branch[], parentsOf: ParentsOf) {
		this.#branches = branches;
		this.#parentsOf = parentsOf;
	}

	// In the order the branches were given.
	findFirstBranchWith(commit: string): Branch | undefined {
		return this.getBranchesWith(commit)[0];
	}

	// In the order the branches were given.
	getBranchesWith(commit: string): Branch[] {
		return this.#getReached()
			.filter(([, commits]) => commits.has(commit))
			.map(([branch]) => branch);
	}

	getState(commit: string): CommitState {
		return commitStateOn(this.getBranchesWith(commit));
	}

	#getReached(): Reached {
		this.#reached ??= this.#branches.map((branch) => [
			branch,
			reachedFrom(branch.tip, this.#parentsOf),
		]);
		return this.#reached;
	}
}

// The state of a commit that the branches given, and no others, have.
export function commitStateOn(branches: readonly Branch[]): CommitState {
	if (branches.some((branch) => branch.remote !== undefined)) {
		return "pushed";
	}
	return branches.length === 0 ? "on-no-branch" : "not-pushed";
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
