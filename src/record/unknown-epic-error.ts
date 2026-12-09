import { UnknownGroupError } from "./unknown-group-error.ts";

export class UnknownEpicError extends UnknownGroupError {
	constructor(project: string, epic: number | string) {
		super(project, "epic", epic);
	}
}
