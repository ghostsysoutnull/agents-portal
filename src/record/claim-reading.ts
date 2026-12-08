import type { Claim, ClaimOfWorkItem } from "./claims.ts";
import type { RecordedEvent } from "./event.ts";
import { compareTimes } from "./is-before.ts";
import { SignOfLifeShowing } from "./sign-of-life-showing.ts";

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

// A claim held up to this time, that moment excluded.
export type EndedClaim = Claim & { readonly endedAt: Temporal.Instant };

// The claims as the events show them up to a time.
export function readClaims(
	events: readonly RecordedEvent[],
	silence: SilenceRule,
	time: Temporal.Instant,
): ClaimReading {
	const reading = new ClaimReading(silence);
	for (const event of events) {
		reading.apply(event);
	}
	reading.expireSilentClaimsAt(time);
	return reading;
}

// Works the claims out from the events, read oldest first and then up to a time.
// It reads the events alone: a session that claimed need not exist.
export class ClaimReading {
	readonly #silence: SilenceRule;
	readonly #held = new Map<number, Claim>();
	readonly #ended: EndedClaim[] = [];
	readonly #lapsed = new Map<number, string>();
	// The sessions whose lapsed claim's work item was archived since: an archive
	// ends every claim on its work item for good.
	readonly #forfeited = new Set<number>();
	readonly #lastSignsOfLife = new Map<number, Temporal.Instant>();
	readonly #showing = new SignOfLifeShowing();

	constructor(silence: SilenceRule) {
		this.#silence = silence;
	}

	apply(event: RecordedEvent): void {
		this.expireSilentClaimsAt(event.at);
		this.#showSignOfLife(event);
		if (event.kind === "item-claimed" && event.actor.kind === "session") {
			this.#begin(event.actor.session, event.details.item, event.at);
		} else if (
			event.kind === "item-finished" ||
			event.kind === "item-released"
		) {
			this.#endClaimsOn(event.details.item, event.at);
		} else if (
			event.kind === "handoff-recorded" &&
			event.actor.kind === "session"
		) {
			this.#end(event.actor.session, event.at);
			this.#forgetLapsed(event.actor.session);
		} else if (event.kind === "item-archived") {
			this.#forfeitLapsedOn(event.details.item);
		}
	}

	// A reading of its own, as this one is cut at the time: this one stays as
	// the events alone made it, to take in more events. It takes in no more.
	copyCutAt(time: Temporal.Instant): ClaimReading {
		const copy = new ClaimReading(this.#silence);
		for (const [session, claim] of this.#held) {
			copy.#held.set(session, claim);
		}
		copy.#ended.push(...this.#ended);
		for (const [session, item] of this.#lapsed) {
			copy.#lapsed.set(session, item);
		}
		for (const session of this.#forfeited) {
			copy.#forfeited.add(session);
		}
		for (const [session, at] of this.#lastSignsOfLife) {
			copy.#lastSignsOfLife.set(session, at);
		}
		copy.expireSilentClaimsAt(time);
		return copy;
	}

	// A claim ended at its session's last sign of life when the session had been
	// silent too long, so it is only seen to end by a later time.
	expireSilentClaimsAt(time: Temporal.Instant): void {
		for (const [session, claim] of this.#held) {
			const lastSignOfLife = this.#lastSignsOfLife.get(session);
			if (
				lastSignOfLife !== undefined &&
				this.#silence.isSilentTooLong(lastSignOfLife, time)
			) {
				this.#end(session, lastSignOfLife);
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

	// Whether the session's lapsed claim was ended for good by an archive.
	isLapsedClaimForfeited(session: number): boolean {
		return this.#forfeited.has(session);
	}

	// Oldest first, by when they ended.
	getEnded(): readonly EndedClaim[] {
		return [...this.#ended];
	}

	// Ended or still held, oldest first, by when they began.
	getOfWorkItem(item: string): readonly ClaimOfWorkItem[] {
		return this.getByWorkItem().get(item) ?? [];
	}

	// Ended or still held, oldest first, by when they began.
	getOfSession(session: number): readonly ClaimOfWorkItem[] {
		return this.#oldestFirst().filter((claim) => claim.session === session);
	}

	// Each work item's claims, ended or still held, oldest first by when they
	// began, by the work item's id.
	getByWorkItem(): ReadonlyMap<string, readonly ClaimOfWorkItem[]> {
		const byWorkItem = new Map<string, ClaimOfWorkItem[]>();
		for (const claim of this.#oldestFirst()) {
			const ofWorkItem = byWorkItem.get(claim.item);
			if (ofWorkItem === undefined) {
				byWorkItem.set(claim.item, [claim]);
			} else {
				ofWorkItem.push(claim);
			}
		}
		return byWorkItem;
	}

	// The ended claims, then those still held, counted as ending at the time.
	getAllUpTo(time: Temporal.Instant): readonly EndedClaim[] {
		const held = this.getHeld().map((claim) => ({ ...claim, endedAt: time }));
		return [...this.#ended, ...held];
	}

	#oldestFirst(): ClaimOfWorkItem[] {
		const claims: ClaimOfWorkItem[] = [...this.#ended, ...this.getHeld()];
		return claims.sort((one, other) =>
			compareTimes(one.beganAt, other.beganAt),
		);
	}

	#showSignOfLife(event: RecordedEvent): void {
		this.#showing.apply(event);
		const session = this.#showing.sessionShown();
		if (session !== undefined) {
			this.#lastSignsOfLife.set(session, event.at);
			this.#forgetLapsed(session);
		}
	}

	#forgetLapsed(session: number): void {
		this.#lapsed.delete(session);
		this.#forfeited.delete(session);
	}

	#forfeitLapsedOn(item: string): void {
		for (const [session, lapsedItem] of this.#lapsed) {
			if (lapsedItem === item) {
				this.#forfeited.add(session);
			}
		}
	}

	// A claim repeated on the item already held goes on as it was.
	#begin(session: number, item: string, at: Temporal.Instant): void {
		if (this.#held.get(session)?.item !== item) {
			this.#end(session, at);
			this.#held.set(session, { item, session, beganAt: at });
		}
	}

	#endClaimsOn(item: string, at: Temporal.Instant): void {
		for (const [session, claim] of this.#held) {
			if (claim.item === item) {
				this.#end(session, at);
			}
		}
	}

	#end(session: number, at: Temporal.Instant): void {
		const claim = this.#held.get(session);
		if (claim !== undefined) {
			this.#ended.push({ ...claim, endedAt: at });
			this.#held.delete(session);
		}
	}
}
