import type { Actor } from "../record/event.ts";
import type { PortalRecord } from "./portal-record.ts";

// The name each session of a project has now, put beside its number in an
// answer. A session with no name gets no key, so its answer is as before.
export class SessionNames {
	readonly #names: ReadonlyMap<number, string>;

	constructor(names: ReadonlyMap<number, string>) {
		this.#names = names;
	}

	// Such as an entry of the feed, a commit or a question: `sessionName`
	// beside its `session`.
	withSessionName<Thing extends { readonly session?: number }>(
		thing: Thing,
	): Thing & { readonly sessionName?: string } {
		const sessionName = this.#nameOf(thing.session);
		return sessionName === undefined ? thing : { ...thing, sessionName };
	}

	// A work item or a retrospective held by a session: `heldByName` beside its
	// `heldBy`.
	withHeldByName<Thing extends { readonly heldBy?: number }>(
		thing: Thing,
	): Thing & { readonly heldByName?: string } {
		const heldByName = this.#nameOf(thing.heldBy);
		return heldByName === undefined ? thing : { ...thing, heldByName };
	}

	// An event or a note: `sessionName` in its actor, when a session did it.
	withActorName<Thing extends { readonly actor: Actor }>(thing: Thing): Thing {
		const { actor } = thing;
		return actor.kind === "session"
			? { ...thing, actor: this.withSessionName(actor) }
			: thing;
	}

	#nameOf(session: number | undefined): string | undefined {
		return session === undefined ? undefined : this.#names.get(session);
	}
}

export function sessionNamesOf(
	record: PortalRecord,
	project: string,
): SessionNames {
	return new SessionNames(record.sessions.getNames(project));
}
