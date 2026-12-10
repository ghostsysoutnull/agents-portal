// The script found no worktree of the name, nor for a removal a branch of it.
export class NoSuchWorktreeError extends Error {
	constructor(name: string) {
		super(NoSuchWorktreeError.lineFor(name));
	}

	// The script's own line for it.
	static lineFor(name: string): string {
		return `There is no worktree ${name}.`;
	}
}
