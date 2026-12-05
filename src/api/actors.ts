import type { Actor } from "../record/event.ts";

export const API_CALLER: Actor = { kind: "api" };

// A call made for a session is recorded as that session, any other as an API
// caller.
export function actorFor(session: number | undefined): Actor {
	return session === undefined ? API_CALLER : { kind: "session", session };
}
