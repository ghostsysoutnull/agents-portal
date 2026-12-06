import { misfitsLine } from "./misfits-line.ts";

// The ids of an order of the open work that do not fit, as they were sent:
// each sort in the order the order first names them, each id once.
export type OpenWorkOrderMisfits = {
	readonly namedTwice: readonly string[];
	readonly notOpen: readonly string[];
	readonly notAWorkItem: readonly string[];
};

export class OpenWorkOrderDoesNotFitError extends Error {
	constructor(misfits: OpenWorkOrderMisfits) {
		super(
			misfitsLine(
				"The order must name open work items of the project, each once.",
				[
					["Named twice", misfits.namedTwice],
					["Not open", misfits.notOpen],
					["Not a work item", misfits.notAWorkItem],
				],
			),
		);
	}
}
