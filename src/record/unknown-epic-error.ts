import { UnknownTitledThingError } from "./unknown-titled-thing-error.ts";

export class UnknownEpicError extends UnknownTitledThingError {
	constructor(project: string, epic: number | string) {
		super(project, "epic", epic);
	}
}
