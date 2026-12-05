import { BranchReach } from "./branch-reach.ts";
import { branchKey, branchNamed } from "./branches.ts";
import { CommitMissingError } from "./commit-missing-error.ts";
import { idsNamedIn } from "./commit-names.ts";
import type { Actor, Branch, EventBody, NewEvent } from "./event.ts";
import type { Repository } from "./repository.ts";

// A commit as the script sends it.
export type StateCommit = {
	readonly id: string;
	readonly parents: readonly string[];
	readonly message: string;
	readonly author: string;
	readonly at: Temporal.Instant;
};

// Where a clone's branches stand, with the commits the portal may lack.
export type RepositoryState = {
	readonly project: string;
	readonly commits: readonly StateCommit[];
	readonly branches: readonly Branch[];
};

// What a state adds to the log, in order: each commit the portal lacks, each
// branch that moved, then each branch that is gone.
export function eventsOfState(
	repository: Repository,
	state: RepositoryState,
	actor: Actor,
): NewEvent[] {
	const brought = commitsBrought(repository, state);
	const bodies: EventBody[] = [
		...commitsRecorded({ repository, brought }, state),
		...movedBranches(repository, state.branches),
		...goneBranches(repository, state.branches),
	];
	return bodies.map((body) => ({ project: state.project, actor, ...body }));
}

// Which branches have a commit is worked out only for a state that brings
// one, since it costs a walk from every branch's tip.
function commitsRecorded(
	known: KnownCommits,
	state: RepositoryState,
): EventBody[] {
	if (known.brought.size === 0) {
		return [];
	}
	const reach = new BranchReach(state.branches, (commit) =>
		parentsOf(commit, known),
	);
	return [...known.brought.values()].map((commit) =>
		commitRecorded(commit, { reach, project: state.project }),
	);
}

// The commits of the state that the portal lacks, by their ids, in the
// state's order. Every commit they and the branches name must be held or
// brought: a parent brought only later is missing.
function commitsBrought(
	repository: Repository,
	state: RepositoryState,
): Map<string, StateCommit> {
	const brought = new Map<string, StateCommit>();
	const isKnown = (commit: string) =>
		repository.has(commit) || brought.has(commit);
	for (const commit of state.commits) {
		if (!repository.has(commit.id)) {
			requireKnown(commit.parents, isKnown);
			brought.set(commit.id, commit);
		}
	}
	requireKnown(
		state.branches.map((branch) => branch.tip),
		isKnown,
	);
	return brought;
}

function requireKnown(
	commits: readonly string[],
	isKnown: (commit: string) => boolean,
): void {
	const missing = commits.find((commit) => !isKnown(commit));
	if (missing !== undefined) {
		throw new CommitMissingError(missing);
	}
}

type KnownCommits = {
	readonly repository: Repository;
	readonly brought: ReadonlyMap<string, StateCommit>;
};

function parentsOf(
	commit: string,
	{ repository, brought }: KnownCommits,
): readonly string[] {
	return brought.get(commit)?.parents ?? repository.getParents(commit);
}

type CommitContext = {
	readonly reach: BranchReach;
	readonly project: string;
};

function commitRecorded(
	commit: StateCommit,
	{ reach, project }: CommitContext,
): EventBody {
	const branch = reach.findFirstBranchWith(commit.id);
	const arrivedPushed = reach.getState(commit.id) === "pushed";
	return {
		kind: "commit-recorded",
		details: {
			commit: commit.id,
			parents: commit.parents,
			message: firstLineOf(commit.message),
			author: commit.author,
			at: inWholeSeconds(commit.at).toString(),
			names: idsNamedIn(commit.message, project),
			...(branch === undefined ? {} : { branch: branchNamed(branch) }),
			...(arrivedPushed ? { arrivedPushed } : {}),
		},
	};
}

// The text before the first line break, \n or \r\n.
function firstLineOf(message: string): string {
	return message.split(/\r?\n/)[0] ?? "";
}

function inWholeSeconds(at: Temporal.Instant): Temporal.Instant {
	return at.round({ smallestUnit: "second", roundingMode: "floor" });
}

function movedBranches(
	repository: Repository,
	branches: readonly Branch[],
): EventBody[] {
	return branches
		.filter((branch) => !repository.standsAt(branch))
		.map((branch) => ({
			kind: "branch-moved",
			details: { ...branchNamed(branch), tip: branch.tip },
		}));
}

// In the order the branches are answered.
function goneBranches(
	repository: Repository,
	branches: readonly Branch[],
): EventBody[] {
	const listed = new Set(branches.map(branchKey));
	return repository
		.getBranches()
		.filter((branch) => !listed.has(branchKey(branch)))
		.map((branch) => ({ kind: "branch-moved", details: branchNamed(branch) }));
}
