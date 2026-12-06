import type { Retrospective } from "./retrospectives.ts";

// The retrospective under way is held by another session, or by none.
export class RetrospectiveNotHeldError extends Error {
	constructor(session: number, { number, item, heldBy }: Retrospective) {
		super(
			`Session ${session} does not hold retrospective ${number}, work item ${item}: ${whatToDo(heldBy)}`,
		);
	}
}

function whatToDo(heldBy: number | undefined): string {
	return heldBy === undefined
		? "start the retrospective to take it over."
		: `session ${heldBy} holds it, so ask that session to finish or hand off.`;
}
