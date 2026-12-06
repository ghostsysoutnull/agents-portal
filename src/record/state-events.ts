import { BranchReach } from "./branch-reach.ts";
import { branchKey, branchNamed, byBranchOrder } from "./branches.ts";
import { CommitMissingError } from "./commit-missing-error.ts";
import { idsNamedIn } from "./commit-names.ts";
import type {
	Actor,
	Branch,
	BranchNamed,
	EventBody,
	NewEvent,
} from "./event.ts";
import { inWholeSeconds } from "./in-whole-seconds.ts";
import type { Remote } from "./remotes.ts";
import type { Repository } from "./repository.ts";

// A commit as the script sends it.
export type StateCommit = {
	readonly id: string;
	readonly parents: readonly string[];
	readonly message: string;
	readonly author: string;
	readonly at: Temporal.Instant;
};

// Where a clone's branches stand, with the commits the portal may lack, and
// its remotes on GitHub. A script from before sends no remotes.
export type RepositoryState = {
	readonly project: string;
	readonly commits: readonly StateCommit[];
	readonly branches: readonly Branch[];
	readonly remotes?: readonly Remote[];
};

// What a state adds to the log, in order: each commit the portal lacks, each
// branch that moved, each branch that is gone, the push, then the remotes.
export function eventsOfState(
	repository: Repository,
	state: RepositoryState,
	actor: Actor,
): NewEvent[] {
	const brought = commitsBrought(repository, state);
	const reach = new BranchReach(state.branches, (commit) =>
		parentsOf(commit, { repository, brought }),
	);
	const moved = movedBranches(repository, state.branches);
	const bodies: EventBody[] = [
		...[...brought.values()].map((commit) =>
			commitRecorded(commit, { reach, project: state.project }),
		),
		...moved.map(branchMoved),
		...goneBranches(repository, state.branches),
		...pushRecorded({ repository, reach }, moved),
		...remotesRecorded(repository, state.remotes),
	];
	return bodies.map((body) => ({ project: state.project, actor, ...body }));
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

function movedBranches(
	repository: Repository,
	branches: readonly Branch[],
): Branch[] {
	return branches.filter((branch) => !repository.standsAt(branch));
}

function branchMoved(branch: Branch): EventBody {
	return {
		kind: "branch-moved",
		details: { ...branchNamed(branch), tip: branch.tip },
	};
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

type PushContext = {
	readonly repository: Repository;
	readonly reach: BranchReach;
};

// None when the state pushes no commit: of those that awaited their first
// push, the ones a remote's branch has once the state is taken. Only a
// remote's branch that moved can push, so with none the walk from every
// branch's tip is spared.
function pushRecorded(
	{ repository, reach }: PushContext,
	moved: readonly Branch[],
): EventBody[] {
	if (!moved.some((branch) => branch.remote !== undefined)) {
		return [];
	}
	const commits = repository
		.getCommitsAwaitingFirstPush()
		.filter((commit) => reach.getState(commit) === "pushed");
	if (commits.length === 0) {
		return [];
	}
	return [
		{
			kind: "push-recorded",
			details: { commits, branches: remoteBranchesWith(commits, reach) },
		},
	];
}

// In the order the branches are answered.
function remoteBranchesWith(
	commits: readonly string[],
	reach: BranchReach,
): BranchNamed[] {
	const branches = new Map(
		commits
			.flatMap((commit) => reach.getBranchesWith(commit))
			.filter((branch) => branch.remote !== undefined)
			.map((branch) => [branchKey(branch), branchNamed(branch)]),
	);
	return [...branches.values()].sort(byBranchOrder);
}

// None when the state has no list of remotes: they stay as they are.
function remotesRecorded(
	repository: Repository,
	remotes: readonly Remote[] | undefined,
): EventBody[] {
	if (remotes === undefined) {
		return [];
	}
	return repository
		.getRemoteChangesTo(remotes)
		.map((details) => ({ kind: "remote-recorded", details }));
}
