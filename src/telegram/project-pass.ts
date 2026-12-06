import type {
	ActivityAnswer,
	ActivityEntry,
} from "../pages/activity-answer.ts";
import { FEED_LENGTH } from "../record/activity-feed.ts";
import { compareTimes } from "../record/is-before.ts";
import type { KeptProject } from "./sent-file.ts";
import { TelegramLines } from "./telegram-lines.ts";

// An entry this old or older at the pass's time is late, and not sent.
const LATE_AGE = Temporal.Duration.from({ hours: 1 });

// The most characters of a message's text, counted as Telegram counts them:
// in UTF-16 units, which is a text's length in JavaScript.
const LONGEST_TEXT = 4000;

export const MORE_HAPPENED_LINE =
	"Some things that happened were not sent. The Activity page has them.";

const SENT_KINDS: ReadonlySet<ActivityEntry["what"]> = new Set([
	"session-took-lead",
	"session-handed-off",
	"session-found-dead",
	"session-came-back",
	"item-claimed",
	"item-finished",
	"defect-filed",
	"push-recorded",
]);

// The one kind whose message rings.
const RINGING_KIND: ActivityEntry["what"] = "session-found-dead";

// A message for the chat. One that rings is sent with a sound.
export type Message = { readonly text: string; readonly rings: boolean };

// What a pass of a project goes by: its Activity answer, read while its
// switch is on, the time the switch is on since, and what is kept of it.
export type ProjectPassSetup = {
	readonly project: string;
	readonly answer: ActivityAnswer;
	readonly onSince: Temporal.Instant;
	readonly kept: KeptProject | undefined;
};

// An entry of the feed, and the entry that follows it there.
type Candidate = {
	readonly entry: ActivityEntry;
	readonly nextOlder: ActivityEntry | undefined;
};

// One pass of a project: what its Activity answer has that is new since what
// is kept of it, the message that says so, and what is kept once the message
// is answered or refused.
export class ProjectPass {
	readonly #answer: ActivityAnswer;
	readonly #onSince: Temporal.Instant;
	readonly #kept: KeptProject | undefined;
	readonly #lines: TelegramLines;
	readonly #time: Temporal.Instant;
	readonly #taken: readonly ActivityEntry[];
	readonly #moreHappened: boolean;
	readonly #text: string;

	constructor({ project, answer, onSince, kept }: ProjectPassSetup) {
		this.#answer = answer;
		this.#onSince = onSince;
		this.#kept = kept;
		this.#lines = new TelegramLines(project);
		this.#time = Temporal.Instant.from(answer.asOf);
		const newEntries = this.#newEntries();
		const fresh = newEntries.filter((candidate) => !this.#isLate(candidate));
		this.#moreHappened =
			fresh.length < newEntries.length || this.#hasFeedMovedOn();
		const { taken, text } = this.#textOf(fresh);
		this.#taken = taken;
		this.#text = text;
	}

	// Undefined with nothing to say.
	findMessage(): Message | undefined {
		if (this.#taken.length === 0 && !this.#moreHappened) {
			return undefined;
		}
		const rings =
			this.#moreHappened ||
			this.#taken.some((entry) => entry.what === RINGING_KIND);
		return { text: this.#text, rings };
	}

	// What is kept once the message is answered or refused, or with nothing
	// to say: the keys of the entries taken, a floor an hour before the pass,
	// and the pass's time. Keys at or before the floor are dropped.
	keptAfter(): KeptProject {
		const hourBefore = this.#time.subtract(LATE_AGE);
		const floor =
			this.#kept === undefined || isLater(hourBefore, this.#kept.floor)
				? hourBefore
				: this.#kept.floor;
		const sent = [...(this.#kept?.sent ?? []), ...this.#taken.map(keyOf)];
		return {
			floor,
			lastPass: this.#time,
			sent: sent.filter((key) => isLater(atOfKey(key), floor)),
		};
	}

	// Oldest first; of two of one time, in the feed's order turned round.
	#newEntries(): readonly Candidate[] {
		const { feed } = this.#answer;
		const start = this.#start();
		const sentKeys = new Set(this.#kept?.sent ?? []);
		return feed
			.map((entry, index) => ({ entry, nextOlder: feed[index + 1] }))
			.filter(
				({ entry }) =>
					SENT_KINDS.has(entry.what) &&
					isLater(Temporal.Instant.from(entry.at), start) &&
					!sentKeys.has(keyOf(entry)),
			)
			.toReversed();
	}

	// The later of the time the switch is on since and the floor kept.
	#start(): Temporal.Instant {
		const floor = this.#kept?.floor;
		return floor !== undefined && isLater(floor, this.#onSince)
			? floor
			: this.#onSince;
	}

	#isLate({ entry }: Candidate): boolean {
		const age = this.#time.since(Temporal.Instant.from(entry.at));
		return Temporal.Duration.compare(age, LATE_AGE) >= 0;
	}

	// The feed no longer reaches back to where the sender left off: it has
	// its 50 entries, and the oldest is later than the start and than the
	// last pass kept.
	#hasFeedMovedOn(): boolean {
		const { feed } = this.#answer;
		const oldest = feed.at(-1);
		if (feed.length < FEED_LENGTH || oldest === undefined) {
			return false;
		}
		const oldestAt = Temporal.Instant.from(oldest.at);
		const lastPass = this.#kept?.lastPass;
		return (
			isLater(oldestAt, this.#start()) &&
			(lastPass === undefined || isLater(oldestAt, lastPass))
		);
	}

	// The fresh entries are taken while the text stays within its length, and
	// at least one is taken.
	#textOf(fresh: readonly Candidate[]): {
		readonly taken: readonly ActivityEntry[];
		readonly text: string;
	} {
		let text = this.#moreHappened ? MORE_HAPPENED_LINE : "";
		const taken: ActivityEntry[] = [];
		for (const { entry, nextOlder } of fresh) {
			const longer = withLine(text, this.#lines.write(entry, nextOlder));
			if (taken.length > 0 && longer.length > LONGEST_TEXT) {
				break;
			}
			text = longer;
			taken.push(entry);
		}
		return { taken, text };
	}
}

// What tells an entry apart: its at, what, session, work item and count, as
// the answer has them, empty where the entry has none.
type KeyFields = {
	readonly at: string;
	readonly what: string;
	readonly session?: number;
	readonly item?: string;
	readonly count?: number;
};

const KEY_SEPARATOR = "|";

function keyOf(entry: ActivityEntry): string {
	const { at, what, session, item, count }: KeyFields = entry;
	return [at, what, session ?? "", item ?? "", count ?? ""].join(KEY_SEPARATOR);
}

function atOfKey(key: string): Temporal.Instant {
	const [at = ""] = key.split(KEY_SEPARATOR);
	return Temporal.Instant.from(at);
}

function isLater(one: Temporal.Instant, other: Temporal.Instant): boolean {
	return compareTimes(one, other) > 0;
}

function withLine(text: string, line: string): string {
	return text === "" ? line : `${text}\n${line}`;
}
