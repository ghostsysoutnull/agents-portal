import type { FeedEntry } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import type { ActorAnswer } from "./item-answer.ts";
import { sessionLink } from "./session-link.ts";

// The words for an API caller, which is who did something with no session.
export const API_CALLER = "an API caller";

// Who did something: such as "session 6", linked to its page, or "an API
// caller".
export function whoText(project: string, actor: ActorAnswer): Html {
	return actor.kind === "session"
		? sessionLink(project, actor.session)
		: html`${API_CALLER}`;
}

// Who made an entry of the feed: an entry with no session was made by an API
// caller.
export function entryWhoText(
	project: string,
	{ session }: Pick<FeedEntry, "session">,
): Html {
	return session === undefined
		? html`${API_CALLER}`
		: sessionLink(project, session);
}
