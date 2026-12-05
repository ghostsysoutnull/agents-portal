import type { FeedEntry } from "./activity-feed.ts";
import type { SilenceRule } from "./claim-reading.ts";
import type { RecordedEvent } from "./event.ts";
import { SignOfLifeShowing } from "./sign-of-life-showing.ts";

export type DeathRule = SilenceRule & {
	foundDeadAt(lastSignOfLife: Temporal.Instant): Temporal.Instant;
};

// Works out from the events, read oldest first, when each session was found
// dead and when it came back, and adds those entries to the feed it is given.
export class SilenceReading {
	readonly #silence: DeathRule;
	readonly #feed: FeedEntry[];
	readonly #lastSignsOfLife = new Map<number, Temporal.Instant>();
	readonly #dead = new Set<number>();
	readonly #showing = new SignOfLifeShowing();

	constructor(silence: DeathRule, feed: FeedEntry[]) {
		this.#silence = silence;
		this.#feed = feed;
	}

	// A session that handed off is no longer watched.
	apply(event: RecordedEvent): void {
		this.findDeadAt(event.at);
		this.#showing.apply(event);
		const session = this.#showing.sessionShown();
		if (session === undefined) {
			return;
		}
		if (this.#dead.delete(session)) {
			this.#feed.push({ at: event.at, what: "session-came-back", session });
		}
		if (event.kind === "handoff-recorded") {
			this.#lastSignsOfLife.delete(session);
		} else {
			this.#lastSignsOfLife.set(session, event.at);
		}
	}

	// A session is found dead once the silence limit has passed, so it is only
	// seen to be dead by a later time.
	findDeadAt(time: Temporal.Instant): void {
		for (const [session, lastSignOfLife] of this.#lastSignsOfLife) {
			if (
				!this.#dead.has(session) &&
				this.#silence.isSilentTooLong(lastSignOfLife, time)
			) {
				this.#dead.add(session);
				const at = this.#silence.foundDeadAt(lastSignOfLife);
				this.#feed.push({ at, what: "session-found-dead", session });
			}
		}
	}
}
