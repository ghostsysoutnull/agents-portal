// Ended in any other way than with an answer or a refusal: with the last line
// the script wrote on its error output, when it wrote one.
export class WorktreeScriptFailedError extends Error {
	constructor(lastErrorLine: string) {
		super(`The worktree script failed: ${lastErrorLine}`.trimEnd());
	}
}
