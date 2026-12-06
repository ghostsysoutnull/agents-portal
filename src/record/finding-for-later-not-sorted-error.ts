import type { FindingNamed } from "./event.ts";

export class FindingForLaterNotSortedError extends Error {
	constructor({ item, number }: FindingNamed) {
		super(
			`Finding ${number} of work item ${item} is for later: only a fault or a rejected finding is sorted.`,
		);
	}
}
