import type { FeedEntry } from "./activity-feed.ts";
import type { SilenceRule } from "./claim-reading.ts";
import { CommitReading, type NamingCommit } from "./commit-reading.ts";
import type { RecordedEvent } from "./event.ts";

type CommitRecorded = Extract<RecordedEvent, { kind: "commit-recorded" }>;

type PushRecorded = Extract<RecordedEvent, { kind: "push-recorded" }>;

// The feed's entries of a project's commits and pushes. The commits that one
// state brought and that arrived pushed are one entry, where the first of
// them stands. A commit's work items and session are added apart, to the
// entries the feed answers alone, since a session costs.
export class CommitFeedEntries {
	readonly #reading: CommitReading;
	readonly #arrivedPushedCounts: ReadonlyMap<number, number>;
	readonly #namingCommits: ReadonlyMap<string, NamingCommit>;

	constructor(
		events: readonly RecordedEvent[],
		silence: SilenceRule,
		time: Temporal.Instant,
	) {
		this.#reading = new CommitReading(events, silence, time);
		this.#arrivedPushedCounts = arrivedPushedCountsIn(events);
		this.#namingCommits = namingCommitsIn(events);
	}

	entriesOf(event: CommitRecorded | PushRecorded): FeedEntry[] {
		if (event.kind === "push-recorded") {
			return [pushEntry(event)];
		}
		if (event.details.arrivedPushed) {
			return this.#arrivedPushedEntries(event);
		}
		return [this.#commitEntry(event)];
	}

	// None for a commit after the first of its state.
	#arrivedPushedEntries(event: CommitRecorded): FeedEntry[] {
		const count = this.#arrivedPushedCounts.get(event.sequence);
		if (count === undefined) {
			return [];
		}
		return [{ at: event.at, what: "commits-arrived-pushed", count }];
	}

	#commitEntry(event: CommitRecorded): FeedEntry {
		const { commit, message, author, branch } = event.details;
		return {
			at: event.at,
			what: "commit-recorded",
			commit,
			message,
			author,
			...(branch === undefined ? {} : { branch }),
		};
	}

	// A commit's entry gains its session, and its work items or its mark, as
	// they are now. Any other entry is as it was.
	withWorkOf(entry: FeedEntry): FeedEntry {
		const named =
			entry.commit === undefined
				? undefined
				: this.#namingCommits.get(entry.commit);
		if (named === undefined) {
			return entry;
		}
		const { workItems, session, namesNoWorkItem } =
			this.#reading.getWorkOf(named);
		return {
			...entry,
			...(session === undefined ? {} : { session }),
			...(namesNoWorkItem === undefined
				? { items: workItems.map(({ id }) => id) }
				: { namesNoWorkItem }),
		};
	}
}

// By the commit's id.
function namingCommitsIn(
	events: readonly RecordedEvent[],
): Map<string, NamingCommit> {
	return new Map(
		events.flatMap((event) =>
			event.kind === "commit-recorded"
				? [
						[
							event.details.commit,
							{
								names: event.details.names,
								at: Temporal.Instant.from(event.details.at),
							},
						] as const,
					]
				: [],
		),
	);
}

function pushEntry(event: PushRecorded): FeedEntry {
	const { commits, branches } = event.details;
	return {
		at: event.at,
		what: "push-recorded",
		count: commits.length,
		branches,
	};
}

// How many commits arrived pushed in each state, by the sequence of the first
// of their events. Those of one state have no branch-moved between them: a
// state moves the remote's branch that has them after its commits.
function arrivedPushedCountsIn(
	events: readonly RecordedEvent[],
): Map<number, number> {
	const counts = new Map<number, number>();
	let firstOfState: number | undefined;
	for (const event of events) {
		if (event.kind === "branch-moved") {
			firstOfState = undefined;
		} else if (
			event.kind === "commit-recorded" &&
			event.details.arrivedPushed
		) {
			firstOfState ??= event.sequence;
			counts.set(firstOfState, (counts.get(firstOfState) ?? 0) + 1);
		}
	}
	return counts;
}
