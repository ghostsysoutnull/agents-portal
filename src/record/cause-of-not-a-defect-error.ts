// A cause recorded after the finish; a finish has NotADefectError.
export class CauseOfNotADefectError extends Error {
	constructor(item: string) {
		super(
			`Work item ${item} is not a defect, so it has no cause: record a cause on a defect.`,
		);
	}
}
