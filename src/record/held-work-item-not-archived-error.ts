export class HeldWorkItemNotArchivedError extends Error {
	constructor(item: string, heldBy: number) {
		super(
			`Work item ${item} is held by session ${heldBy}: it can be archived when no session holds it.`,
		);
	}
}
