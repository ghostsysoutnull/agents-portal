import { type Claims, claimEvent } from "./claims.ts";
import type { NewEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import type { Sessions } from "./sessions.ts";

export type SignOfLife = {
	readonly project: string;
	readonly session: number;
};

// What the caller has to tell the agent: that it was taken for dead, and what
// became of the work item it held.
export type SignOfLifeAnswer =
	| { readonly cameBack: false }
	| { readonly cameBack: true }
	| {
			readonly cameBack: true;
			readonly item: string;
			readonly regained: boolean;
	  };

export class SignsOfLife {
	readonly #log: EventLog;
	readonly #sessions: Sessions;
	readonly #claims: Claims;

	constructor(log: EventLog, sessions: Sessions, claims: Claims) {
		this.#log = log;
		this.#sessions = sessions;
		this.#claims = claims;
	}

	// Answers with what became of the session, because once the sign of life
	// is recorded the log no longer shows that it was dead.
	record({ project, session }: SignOfLife): SignOfLifeAnswer {
		this.#sessions.requireNotEnded(project, session);
		if (this.#sessions.get(project, session).state !== "dead") {
			this.#log.add(seenEvent(project, session));
			return { cameBack: false };
		}
		const item = this.#findLapsedItem(project, session);
		if (item === undefined) {
			this.#log.add(seenEvent(project, session));
			return { cameBack: true };
		}
		return this.#cameBackTo(project, session, item);
	}

	#findLapsedItem(project: string, session: number): string | undefined {
		return this.#claims
			.getLapsed(project)
			.find((lapsed) => lapsed.session === session)?.item;
	}

	#cameBackTo(project: string, session: number, item: string) {
		const regained = this.#claims.mayRegain({ session, item });
		const events = regained
			? [seenEvent(project, session), claimEvent(item, session)]
			: [seenEvent(project, session)];
		this.#log.addAll(events);
		return { cameBack: true, item, regained } as const;
	}
}

function seenEvent(project: string, session: number): NewEvent {
	return {
		project,
		actor: { kind: "session", session },
		kind: "session-seen",
		details: {},
	};
}
