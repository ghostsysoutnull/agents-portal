import type { CommitDetail } from "../record/commits.ts";

// A commit as the addresses answer it: the ids its message names are not
// answered, only the work items among them.
export function commitAnswer({ names: _names, ...commit }: CommitDetail) {
	return commit;
}
