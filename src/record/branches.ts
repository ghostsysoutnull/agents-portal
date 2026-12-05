import type { BranchNamed } from "./event.ts";

// The text that tells one branch from another.
export function branchKey({ name, remote }: BranchNamed): string {
	return JSON.stringify([remote ?? "", name]);
}

// The branch's name and remote, without its tip.
export function branchNamed({ name, remote }: BranchNamed): BranchNamed {
	return remote === undefined ? { name } : { name, remote };
}

// The clone's branches first, by name, then the remotes' by remote and then
// by name. A remote is never empty text, so a branch of the clone sorts first.
// Names are compared as plain text, so "Z" comes before "a".
export function byBranchOrder(first: BranchNamed, second: BranchNamed): number {
	return (
		comparePlainText(first.remote ?? "", second.remote ?? "") ||
		comparePlainText(first.name, second.name)
	);
}

function comparePlainText(first: string, second: string): number {
	if (first === second) {
		return 0;
	}
	return first < second ? -1 : 1;
}
