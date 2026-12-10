import type { ModelRequestDetails, RecordedEvent } from "./event.ts";
import { isBefore } from "./is-before.ts";

// How full a session's context is: the tokens in it, when its main agent has
// made a model request, and the share of it used, when one is recorded.
export type SessionContext = {
	readonly tokens?: number;
	readonly share?: number;
};

type LastRequest = {
	readonly madeAt: Temporal.Instant;
	readonly tokens: number;
};

// Works out from a project's events, read oldest first, how full the context
// of each session is: the tokens of its main agent's model request made last,
// and the share recorded last. A sub-agent's request has a context of its own,
// so it never counts.
export class ContextReading {
	readonly #lastRequests = new Map<number, LastRequest>();
	readonly #shares = new Map<number, number>();

	apply(event: RecordedEvent): void {
		if (event.actor.kind !== "session") {
			return;
		}
		const { session } = event.actor;
		if (event.kind === "model-request-reported") {
			this.#request(session, event.details);
		} else if (event.kind === "context-reported") {
			this.#shares.set(session, event.details.share);
		}
	}

	// The context of each session that has tokens or a share, by its number.
	getAll(): ReadonlyMap<number, SessionContext> {
		const contexts = new Map<number, SessionContext>();
		for (const [session, { tokens }] of this.#lastRequests) {
			contexts.set(session, { tokens });
		}
		for (const [session, share] of this.#shares) {
			contexts.set(session, { ...contexts.get(session), share });
		}
		return contexts;
	}

	findShare(session: number): number | undefined {
		return this.#shares.get(session);
	}

	// Of two requests made at one moment, the one recorded later is the last.
	#request(session: number, details: ModelRequestDetails): void {
		if (details.subAgentId !== undefined) {
			return;
		}
		const madeAt = Temporal.Instant.from(details.madeAt);
		const last = this.#lastRequests.get(session);
		if (last === undefined || !isBefore(madeAt, last.madeAt)) {
			this.#lastRequests.set(session, { madeAt, tokens: tokensIn(details) });
		}
	}
}

function tokensIn({
	inputTokens,
	cacheReadTokens,
	cacheCreationTokens,
}: ModelRequestDetails): number {
	return inputTokens + cacheReadTokens + cacheCreationTokens;
}
