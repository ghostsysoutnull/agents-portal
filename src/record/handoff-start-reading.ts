import {
	type DeathListener,
	type DeathRule,
	DeathWatch,
} from "./death-watch.ts";
import type { RecordedEvent } from "./event.ts";

// A claim of a work item by a session.
type SessionClaim = {
	readonly session: number;
	readonly item: string;
};

// Works out, from the events read oldest first, the time each session's
// handoff that stands was started. A handoff stands from its start until the
// session's next claim that is not a claim regained. A claim regained is the
// claim that comes straight after, in the log's order, the event that brought
// the session back from dead, for the work item its claim lapsed on. Times do
// not tell it: the real clock gives each event its own time, and a fixed one
// gives a session's own claim the time of its sign of life.
export class HandoffStartReading implements DeathListener {
	readonly #startedAt = new Map<number, Temporal.Instant>();
	// The work item each session holds, or held when it was found dead.
	readonly #heldItems = new Map<number, string>();
	readonly #watch: DeathWatch;
	#regainable: SessionClaim | undefined;

	constructor(deathRule: DeathRule) {
		this.#watch = new DeathWatch(deathRule, this);
	}

	apply(event: RecordedEvent): void {
		const regainable = this.#regainable;
		this.#regainable = undefined;
		this.#watch.apply(event);
		if (event.kind === "handoff-started" && event.actor.kind === "session") {
			this.#start(event.actor.session, event.at);
		} else if (
			event.kind === "item-claimed" &&
			event.actor.kind === "session"
		) {
			const claim = { session: event.actor.session, item: event.details.item };
			this.#claim(claim, regainable);
		} else if (
			event.kind === "item-released" ||
			event.kind === "item-finished"
		) {
			this.#endClaimOn(event.details.item);
		}
	}

	findStartOf(session: number): Temporal.Instant | undefined {
		return this.#startedAt.get(session);
	}

	// A session found dead has no lane; its handoff stands again if it comes
	// back.
	foundDead(): void {}

	cameBack(session: number): void {
		const item = this.#heldItems.get(session);
		this.#regainable = item === undefined ? undefined : { session, item };
	}

	#start(session: number, at: Temporal.Instant): void {
		if (!this.#startedAt.has(session)) {
			this.#startedAt.set(session, at);
		}
	}

	#claim(claim: SessionClaim, regainable: SessionClaim | undefined): void {
		const isRegained =
			regainable?.session === claim.session && regainable.item === claim.item;
		if (!isRegained) {
			this.#startedAt.delete(claim.session);
		}
		this.#endClaimOn(claim.item);
		this.#heldItems.set(claim.session, claim.item);
	}

	// Whoever held it, the session that claims it next or no session holds it.
	#endClaimOn(item: string): void {
		for (const [session, held] of this.#heldItems) {
			if (held === item) {
				this.#heldItems.delete(session);
			}
		}
	}
}

// The time the session's handoff that stands was started, if one stands.
export function findHandoffStart(
	events: readonly RecordedEvent[],
	deathRule: DeathRule,
	session: number,
): Temporal.Instant | undefined {
	const reading = new HandoffStartReading(deathRule);
	for (const event of events) {
		reading.apply(event);
	}
	return reading.findStartOf(session);
}
