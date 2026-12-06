import type { SilenceRule } from "./claim-reading.ts";
import type { RecordedEvent } from "./event.ts";
import { SignOfLifeShowing } from "./sign-of-life-showing.ts";

export type DeathRule = SilenceRule & {
	foundDeadAt(lastSignOfLife: Temporal.Instant): Temporal.Instant;
};

// What a reading is told as the watch reads the events.
export type DeathListener = {
	foundDead(session: number, at: Temporal.Instant): void;
	cameBack(session: number, at: Temporal.Instant): void;
};

// Reads the events oldest first and tells its listener when each session was
// found dead and when it came back: the one place that decides when a session
// is found dead. A session that handed off is no longer watched.
export class DeathWatch {
	readonly #rule: DeathRule;
	readonly #listener: DeathListener;
	readonly #lastSignsOfLife = new Map<number, Temporal.Instant>();
	readonly #dead = new Set<number>();
	readonly #showing = new SignOfLifeShowing();

	constructor(rule: DeathRule, listener: DeathListener) {
		this.#rule = rule;
		this.#listener = listener;
	}

	// A death at the very time of the event comes before the event.
	apply(event: RecordedEvent): void {
		this.findDeadAt(event.at);
		this.#showing.apply(event);
		const session = this.#showing.sessionShown();
		if (session === undefined) {
			return;
		}
		if (this.#dead.delete(session)) {
			this.#listener.cameBack(session, event.at);
		}
		if (event.kind === "handoff-recorded") {
			this.#lastSignsOfLife.delete(session);
		} else {
			this.#lastSignsOfLife.set(session, event.at);
		}
	}

	// A session is found dead at its last sign of life plus the silence limit,
	// so it is only seen to be dead by a later time.
	findDeadAt(time: Temporal.Instant): void {
		for (const [session, lastSignOfLife] of this.#lastSignsOfLife) {
			if (
				!this.#dead.has(session) &&
				this.#rule.isSilentTooLong(lastSignOfLife, time)
			) {
				this.#dead.add(session);
				this.#listener.foundDead(
					session,
					this.#rule.foundDeadAt(lastSignOfLife),
				);
			}
		}
	}
}
