import type { FindingNamed } from "./event.ts";

export class FindingListedTwiceError extends Error {
	constructor({ item, number }: FindingNamed) {
		super(
			`Finding ${number} of work item ${item} is in the list twice: list each finding once.`,
		);
	}
}
