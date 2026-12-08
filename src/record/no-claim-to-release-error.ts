export class NoClaimToReleaseError extends Error {
	constructor(item: string) {
		super(
			`Work item ${item} is held by no session: there is no claim to release.`,
		);
	}
}
