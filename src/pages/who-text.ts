import type { FeedEntry } from "./activity-answer.ts";
import type { ActorAnswer } from "./item-answer.ts";

// The words for an API caller, which is who did something with no session.
export const API_CALLER = "an API caller";

// Who did something: such as "session 6", or "an API caller".
export function whoText(actor: ActorAnswer): string {
	return actor.kind === "session" ? sessionText(actor.session) : API_CALLER;
}

// Such as "session 6".
export function sessionText(session: number): string {
	return `session ${session}`;
}

// Who made an entry of the feed: an entry with no session was made by an API
// caller.
export function entryWhoText({ session }: Pick<FeedEntry, "session">): string {
	return session === undefined ? API_CALLER : sessionText(session);
}
