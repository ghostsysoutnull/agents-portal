// A change of a worktree needs the clone, which no install has made known.
export class NoCloneKnownError extends Error {
	constructor() {
		super("The portal does not know where this project's clone is.");
	}
}
