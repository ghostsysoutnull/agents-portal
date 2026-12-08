import { CAUSE_UNKNOWN } from "./finish-rules.ts";

// A cause recorded after the finish names a work item: it takes no cause away.
export class UnknownIsNoCauseError extends Error {
	constructor(item: string) {
		super(
			`"${CAUSE_UNKNOWN}" is no work item: name the work item that caused ${item}.`,
		);
	}
}
