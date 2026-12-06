import type { FeedEntry } from "./activity-feed.ts";
import { type DeathRule, DeathWatch } from "./death-watch.ts";
import type { RecordedEvent } from "./event.ts";

// Works out from the events, read oldest first, when each session was found
// dead and when it came back, and adds those entries to the feed it is given.
export class SilenceReading {
	readonly #feed: FeedEntry[];
	readonly #watch: DeathWatch;

	constructor(silence: DeathRule, feed: FeedEntry[]) {
		this.#feed = feed;
		this.#watch = new DeathWatch(silence, {
			foundDead: (session, at) =>
				this.#feed.push({ at, what: "session-found-dead", session }),
			cameBack: (session, at) =>
				this.#feed.push({ at, what: "session-came-back", session }),
		});
	}

	apply(event: RecordedEvent): void {
		this.#watch.apply(event);
	}

	findDeadAt(time: Temporal.Instant): void {
		this.#watch.findDeadAt(time);
	}
}
