import type { ActorAnswer } from "./item-answer.ts";

// Who did something: such as "session 6", or "an API caller".
export function whoText(actor: ActorAnswer): string {
	return actor.kind === "session"
		? `session ${actor.session}`
		: "an API caller";
}
