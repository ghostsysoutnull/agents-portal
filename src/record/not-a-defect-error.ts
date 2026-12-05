export class NotADefectError extends Error {
	constructor(item: string) {
		super(
			`Work item ${item} is not a defect, so it has no cause: finish it again without a cause.`,
		);
	}
}
