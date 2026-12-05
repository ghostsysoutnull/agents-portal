import type { Claim } from "./claims.ts";
import type { RecordedEvent } from "./event.ts";
import { sessionShownBy } from "./silence.ts";

export type SilenceRule = {
	isSilentTooLong(
		lastSignOfLife: Temporal.Instant,
		time: Temporal.Instant,
	): boolean;
};

export type LapsedClaim = {
	readonly session: number;
	readonly item: string;
};

// Works the claims out from the events, read oldest first and then up to a time.
// It reads the events alone: a session that claimed need not exist.
export class ClaimReading {
	readonly #silence: SilenceRule;
	readonly #held = new Map<number, Claim>();
	readonly #lapsed = new Map<number, string>();
	readonly #lastSignsOfLife = new Map<number, Temporal.Instant>();

	constructor(silence: SilenceRule) {
		this.#silence = silence;
	}

	apply(event: RecordedEvent): void {
		this.expireSilentClaimsAt(event.at);
		this.#showSignOfLife(event);
		if (event.kind === "item-claimed" && event.actor.kind === "session") {
			this.#begin(event.actor.session, event.details.item, event.at);
		} else if (event.kind === "item-finished") {
			this.#endClaimsOn(event.details.item);
		} else if (
			event.kind === "handoff-recorded" &&
			event.actor.kind === "session"
		) {
			this.#held.delete(event.actor.session);
			this.#lapsed.delete(event.actor.session);
		}
	}

	// A claim ended when its session had been silent too long, so it is only
	// seen to end by a later time.
	expireSilentClaimsAt(time: Temporal.Instant): void {
		for (const [session, claim] of this.#held) {
			if (this.#isSilentTooLong(session, time)) {
				this.#held.delete(session);
				this.#lapsed.set(session, claim.item);
			}
		}
	}

	getHeld(): readonly Claim[] {
		return [...this.#held.values()];
	}

	// The claims of the sessions that have shown no sign of life since.
	getLapsed(): readonly LapsedClaim[] {
		return [...this.#lapsed].map(([session, item]) => ({ session, item }));
	}

	#isSilentTooLong(session: number, time: Temporal.Instant): boolean {
		const lastSignOfLife = this.#lastSignsOfLife.get(session);
		return (
			lastSignOfLife !== undefined &&
			this.#silence.isSilentTooLong(lastSignOfLife, time)
		);
	}

	#showSignOfLife(event: RecordedEvent): void {
		const session = sessionShownBy(event);
		if (session !== undefined) {
			this.#lastSignsOfLife.set(session, event.at);
			this.#lapsed.delete(session);
		}
	}

	// A claim repeated on the item already held goes on as it was.
	#begin(session: number, item: string, at: Temporal.Instant): void {
		if (this.#held.get(session)?.item !== item) {
			this.#held.delete(session);
			this.#held.set(session, { item, session, beganAt: at });
		}
	}

	#endClaimsOn(item: string): void {
		for (const [session, claim] of this.#held) {
			if (claim.item === item) {
				this.#held.delete(session);
			}
		}
	}
}
