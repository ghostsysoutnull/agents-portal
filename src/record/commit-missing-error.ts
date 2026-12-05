export class CommitMissingError extends Error {
	readonly commit: string;

	constructor(commit: string) {
		super(
			`The portal lacks commit ${commit}: send every commit that a branch has.`,
		);
		this.commit = commit;
	}
}
