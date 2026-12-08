export class DefectNotDoneError extends Error {
	constructor(item: string) {
		super(
			`Work item ${item} is not done: its cause is stated when it is finished.`,
		);
	}
}
