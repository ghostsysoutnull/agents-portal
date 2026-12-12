import { CommitFeedEntries } from "./commit-feed-entries.ts";
import { CommitReading } from "./commit-reading.ts";
import type { EpicEvent } from "./epics.ts";
import {
	type BranchNamed,
	EDITABLE_FIELDS,
	type EditableField,
	type FindingNamed,
	type QuestionAnsweredDetails,
	type RecordedEvent,
	type SetSuggestionState,
	type StepsOutcome,
	TITLE_AND_DESCRIPTION_FIELDS,
	type WorkItemKind,
	type WorktreeChange,
	type WorktreePlace,
} from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { type GroupTitleKeys, GroupTitles } from "./group-titles.ts";
import { compareTimes, isBefore } from "./is-before.ts";
import type { ProjectReadings } from "./project-readings.ts";
import {
	type RunAsRead,
	subAgentKey,
	workStartedAfter,
} from "./run-reading.ts";
import { SilenceReading } from "./silence-reading.ts";
import type { SliceEvent } from "./slices.ts";
import {
	type NumberAndTitle,
	type WorkItemNow,
	workItemsNowIn,
} from "./work-items-now.ts";

export type FeedWhat =
	| "session-took-lead"
	| "session-handed-off"
	| "session-found-dead"
	| "session-came-back"
	| "item-created"
	| "defect-filed"
	| "item-claimed"
	| "item-released"
	| "item-finished"
	| "item-edited"
	| "item-placed"
	| "item-placed-in-epic"
	| "item-archived"
	| "item-restored"
	| "note-added"
	| "order-set"
	| "cause-recorded"
	| "finding-recorded"
	| "finding-rejected"
	| "finding-withdrawn"
	| "slice-created"
	| "slice-edited"
	| "slices-ordered"
	| "slice-archived"
	| "slice-restored"
	| "epic-created"
	| "epic-edited"
	| "epic-archived"
	| "epic-restored"
	| "sub-agent-started"
	| "sub-agent-finished"
	| "commit-recorded"
	| "commits-arrived-pushed"
	| "push-recorded"
	| "telegram-switched"
	| "findings-sorted"
	| "suggestion-made"
	| "suggestion-state-set"
	| "question-asked"
	| "question-answered"
	| "message-sent"
	| "clone-located"
	| "worktree-made"
	| "worktree-brought-up-to-date"
	| "worktree-removed"
	// Only a retrospective's history has it, never the feed.
	| "kind-created";

// A field that does not apply to an entry is absent.
export type FeedEntry = GroupTitleKeys & {
	readonly at: Temporal.Instant;
	readonly what: FeedWhat;
	readonly session?: number;
	readonly item?: string;
	// The work items put first in the open work, in the order given, or the
	// ids a commit's message names that are work items of the project now.
	readonly items?: readonly string[];
	// The title the work item has now, not the one it had then.
	readonly itemTitle?: string;
	// The slice and the epic the work item is in now.
	readonly itemSlice?: NumberAndTitle;
	readonly itemEpic?: NumberAndTitle;
	readonly cause?: string;
	readonly causeTitle?: string;
	readonly slice?: number;
	// The slice or the epic a work item was placed from.
	readonly from?: number;
	readonly epic?: number;
	readonly changed?: readonly EditableField[];
	// The whole text of a note, of a finding, of a suggestion, of a question
	// or of a message, as it was recorded.
	readonly text?: string;
	// What a handoff says was done, whole.
	readonly done?: string;
	readonly foundBy?: string;
	readonly countsAgainst?: string;
	// The work item a finding for later concerns.
	readonly forLater?: string;
	readonly subAgentId?: string;
	readonly subAgentType?: string;
	// When a finished sub-agent started, when its start is known.
	readonly startedAt?: Temporal.Instant;
	// A commit's id, or the one that put a suggestion into effect.
	readonly commit?: string;
	readonly message?: string;
	readonly author?: string;
	readonly branch?: BranchNamed;
	readonly namesNoWorkItem?: true;
	// How many commits arrived pushed, or were pushed.
	readonly count?: number;
	readonly branches?: readonly BranchNamed[];
	// The address of a commit's page on GitHub, as the commit is now.
	readonly web?: string;
	// Whether a turn of the switch turned Telegram on.
	readonly on?: boolean;
	// How many findings a sorting put under a kind, and under how many kinds.
	readonly findingCount?: number;
	readonly kindCount?: number;
	// A suggestion's number, the state it was set to, and why it helped or was
	// withdrawn.
	readonly suggestion?: number;
	readonly state?: SetSuggestionState;
	readonly why?: string;
	// The name of a kind of fault made.
	readonly name?: string;
	// A question's number, and the answer given to it and where, or where a
	// change of a worktree was asked.
	readonly question?: number;
	readonly answer?: string;
	readonly where?: QuestionAnsweredDetails["where"] | WorktreePlace;
	// A message's number: `message` is a commit's message.
	readonly messageNumber?: number;
	// The main folder of a clone made known.
	readonly folder?: string;
	// The name of a worktree made, brought up to date or removed, and how its
	// steps went.
	readonly worktree?: string;
	readonly steps?: StepsOutcome;
};

// How many entries the feed holds at most.
export const FEED_LENGTH = 50;

type ItemEvent = Extract<RecordedEvent, { details: { item: string } }>;

// What the feed is read with: one time, for the sessions found dead and for
// a commit's session alike.
type FeedReading = EntryReading & { readonly now: Temporal.Instant };

// What an event's entries are read with, besides the event.
type EntryReading = {
	readonly commitEntries: CommitFeedEntries;
	readonly findings: ReadonlyMap<string, FoundText>;
	// The session that asked each question, by the question's number.
	readonly askedBy: ReadonlyMap<number, number>;
};

// What the entry of a rejection or a withdrawal says of its finding.
type FoundText = { readonly text: string; readonly foundBy: string };

// A message names the work item its session held, yet is not something that
// happened to it.
const NOT_LAST_OF_WORK_ITEM: ReadonlySet<FeedWhat> = new Set(["message-sent"]);

// The feed of a project, and the last entry of each of some of its work items,
// by the work item's id.
export type FeedWithLast = {
	readonly feed: readonly FeedEntry[];
	readonly last: ReadonlyMap<string, FeedEntry>;
};

// Every entry of a feed, newest first, as recorded, and how an entry is told
// as things are now.
type WholeFeed = {
	readonly newestFirst: readonly FeedEntry[];
	readonly asNow: (entry: FeedEntry) => FeedEntry;
};

// Works a project's feed out from its events: what happened in it, one entry
// for each thing, without model requests, tool runs and signs of life.
export class ActivityFeed {
	readonly #log: EventLog;
	readonly #readings: ProjectReadings;

	constructor(log: EventLog, readings: ProjectReadings) {
		this.#log = log;
		this.#readings = readings;
	}

	// The last entries, newest first, counted after a finished sub-agent's start
	// is left out.
	getOf(project: string): readonly FeedEntry[] {
		return this.getWithLastOf(project, []).feed;
	}

	// The newest entry of the whole feed that names each work item asked for as
	// its `item`, a message's left out, by the work item's id. An id with no
	// such entry, as one that is no work item of the project, is left out.
	getLastOf(
		project: string,
		items: readonly string[],
	): ReadonlyMap<string, FeedEntry> {
		return this.getWithLastOf(project, items).last;
	}

	// The feed and the last entries of the work items asked for together, the
	// entries worked out once for both.
	getWithLastOf(project: string, items: readonly string[]): FeedWithLast {
		const { newestFirst, asNow } = this.#readWhole(project);
		const asked = new Set(items);
		const last = new Map<string, FeedEntry>();
		for (const entry of newestFirst) {
			if (
				entry.item !== undefined &&
				asked.has(entry.item) &&
				!NOT_LAST_OF_WORK_ITEM.has(entry.what)
			) {
				last.set(entry.item, last.get(entry.item) ?? asNow(entry));
			}
		}
		return { feed: newestFirst.slice(0, FEED_LENGTH).map(asNow), last };
	}

	// Every entry at or after the time, oldest first and as things are now, with
	// no limit. Of two entries of the same time the one recorded first comes
	// first.
	getSince(project: string, from: Temporal.Instant): readonly FeedEntry[] {
		const { newestFirst, asNow } = this.#readWhole(project);
		return newestFirst
			.filter(({ at }) => !isBefore(at, from))
			.toReversed()
			.map(asNow);
	}

	// Every entry, newest first, and how one is told as things are now, which
	// is done only for the entries answered. Reversed before the sort, which is
	// stable, so that of two entries of the same time the one recorded later
	// comes first.
	#readWhole(project: string): WholeFeed {
		this.#readings.getProject(project);
		const events = this.#log.getEvents(project);
		const kept = this.#readings.getWorkItems(project);
		const workItems = workItemsNowIn(events, kept);
		const groupTitles = new GroupTitles(events);
		const now = this.#log.now();
		const commitEntries = new CommitFeedEntries(
			events,
			new CommitReading(kept, this.#readings.readClaims(project, now)),
		);
		const reading = {
			commitEntries,
			findings: foundTextsIn(events),
			askedBy: askedByIn(events),
			now,
		};
		return {
			newestFirst: this.#read(project, events, reading)
				.toReversed()
				.sort(newestFirst),
			asNow: (entry) =>
				withGroupTitles(
					withWorkItemsNow(commitEntries.withCommitAsNow(entry), workItems),
					groupTitles,
				),
		};
	}

	// In the order they were recorded. A sub-agent's start is known only from
	// its first report, which comes after anything else of that time.
	#read(
		project: string,
		events: readonly RecordedEvent[],
		reading: FeedReading,
	): readonly FeedEntry[] {
		const entries: FeedEntry[] = [];
		const silenceReading = new SilenceReading(this.#readings, entries);
		for (const event of events) {
			silenceReading.apply(event);
			entries.push(...entriesOf(event, reading));
		}
		silenceReading.findDeadAt(reading.now);
		return withSubAgentRuns(
			entries,
			this.#readings.readWorkUpTo(project, reading.now).runs,
		);
	}
}

// A sub-agent has one entry for each of its ends, with the start of the work
// that end closed when that is known. One at work, or at work again, has the
// entry of its start.
function withSubAgentRuns(
	entries: readonly FeedEntry[],
	runs: readonly RunAsRead[],
): readonly FeedEntry[] {
	const runsByKey = new Map(runs.map((run) => [subAgentKey(run), run]));
	const finished = new Set(entries.filter(isSubAgentFinish).map(subAgentKey));
	const atWork = runs.filter(
		(run) =>
			!finished.has(subAgentKey(run)) || run.startedAgainAt !== undefined,
	);
	return [
		...withEndStarts(entries, runsByKey),
		...atWork.flatMap(subAgentStartedEntries),
	];
}

function isSubAgentFinish(entry: FeedEntry): boolean {
	return entry.what === "sub-agent-finished";
}

// Each end starts from where the end before it, of the same run, left off.
function withEndStarts(
	entries: readonly FeedEntry[],
	runsByKey: ReadonlyMap<string, RunAsRead>,
): FeedEntry[] {
	const ends = entries.filter(isSubAgentFinish);
	return entries.map((entry) => {
		const run = runsByKey.get(subAgentKey(entry));
		if (!isSubAgentFinish(entry) || run === undefined) {
			return entry;
		}
		const endBefore = latestEndBefore(entry, ends);
		const startedAt =
			endBefore === undefined
				? firstStartBefore(run, entry.at)
				: workStartedAfter(run.underWay, endBefore, entry.at);
		return startedAt === undefined ? entry : { ...entry, startedAt };
	});
}

// The run's start for a first end, when work was reported before it.
function firstStartBefore(
	run: RunAsRead,
	end: Temporal.Instant,
): Temporal.Instant | undefined {
	return run.underWay.some(({ to }) => !isBefore(end, to))
		? run.startedAt
		: undefined;
}

function latestEndBefore(
	end: FeedEntry,
	ends: readonly FeedEntry[],
): Temporal.Instant | undefined {
	return ends
		.filter((other) => sameRun(end, other) && isBefore(other.at, end.at))
		.map(({ at }) => at)
		.sort(compareTimes)
		.at(-1);
}

function sameRun(one: FeedEntry, other: FeedEntry): boolean {
	return subAgentKey(one) === subAgentKey(other);
}

// With its work item's title and place as they are now, and its cause's
// title. Nothing for a work item the entry does not name.
function withWorkItemsNow(
	entry: FeedEntry,
	workItems: ReadonlyMap<string, WorkItemNow>,
): FeedEntry {
	const causeTitle = findNow(entry.cause, workItems)?.itemTitle;
	return {
		...entry,
		...findNow(entry.item, workItems),
		...(causeTitle === undefined ? {} : { causeTitle }),
	};
}

// With the titles, as they are now, of the slice or the epic it names.
function withGroupTitles(entry: FeedEntry, titles: GroupTitles): FeedEntry {
	return { ...entry, ...titles.keysFor(entry.what, entry) };
}

function findNow(
	item: string | undefined,
	workItems: ReadonlyMap<string, WorkItemNow>,
): WorkItemNow | undefined {
	return item === undefined ? undefined : workItems.get(item);
}

function newestFirst(one: FeedEntry, other: FeedEntry): number {
	return compareTimes(other.at, one.at);
}

function entriesOf(
	event: RecordedEvent,
	{ commitEntries, findings, askedBy }: EntryReading,
): FeedEntry[] {
	switch (event.kind) {
		case "session-started":
			return [sessionEntry(event, "session-took-lead")];
		case "handoff-recorded":
			return [
				{
					...sessionEntry(event, "session-handed-off"),
					done: event.details.done,
				},
			];
		case "item-created":
			return [itemEntry(event, whatCreated(event.details.kind))];
		case "item-claimed":
		case "item-released":
		case "item-finished":
		case "item-archived":
		case "item-restored":
			return [itemEntry(event, event.kind)];
		case "note-added":
			return [{ ...itemEntry(event, event.kind), text: event.details.text }];
		case "finding-rejected":
		case "finding-withdrawn":
			return [
				{
					...itemEntry(event, event.kind),
					...findings.get(findingKey(event.details)),
				},
			];
		case "finding-recorded":
			return isRecordedAsRejected(event) ? [] : [recordedEntry(event)];
		case "item-edited":
			return [
				{
					...itemEntry(event, event.kind),
					changed: changedBy(EDITABLE_FIELDS, event.details),
				},
			];
		case "item-placed":
		case "item-placed-in-epic":
			return [{ ...sessionEntry(event, event.kind), ...event.details }];
		case "cause-recorded":
			return [{ ...itemEntry(event, event.kind), cause: event.details.cause }];
		case "order-set":
			return [{ ...sessionEntry(event, event.kind), ...event.details }];
		case "slice-created":
		case "slice-archived":
		case "slice-restored":
			return [sliceEntry(event)];
		case "slice-edited":
			return [
				{
					...sliceEntry(event),
					changed: changedBy(TITLE_AND_DESCRIPTION_FIELDS, event.details),
				},
			];
		case "slices-ordered":
			return [sessionEntry(event, event.kind)];
		case "epic-created":
		case "epic-archived":
		case "epic-restored":
			return [epicEntry(event)];
		case "epic-edited":
			return [
				{
					...epicEntry(event),
					changed: changedBy(TITLE_AND_DESCRIPTION_FIELDS, event.details),
				},
			];
		case "sub-agent-finished":
			return [subAgentFinishedEntry(event)];
		case "commit-recorded":
		case "push-recorded":
			return commitEntries.entriesOf(event);
		case "telegram-switched":
			return [{ ...sessionEntry(event, event.kind), on: event.details.on }];
		case "findings-sorted":
			return [sortingEntry(event)];
		case "suggestion-made":
			return [suggestionMadeEntry(event)];
		case "suggestion-state-set":
			return [stateSetEntry(event)];
		case "question-asked":
			return [askedEntry(event)];
		case "question-answered":
			return [answeredEntry(event, askedBy)];
		case "message-sent":
			return [messageEntry(event)];
		case "clone-located":
			return [
				{ ...sessionEntry(event, event.kind), folder: event.details.folder },
			];
		case "worktree-made":
		case "worktree-brought-up-to-date":
		case "worktree-removed":
			return [worktreeEntry(event)];
		default:
			return [];
	}
}

// Its finding-rejected event, added with it, is its one entry. A fault counts
// against someone, and a finding for later concerns a work item. The Item
// page's history has the same rule in isRecordedAsRejected of
// history-section.ts: the pages read no type of the record.
function isRecordedAsRejected(
	event: Extract<RecordedEvent, { kind: "finding-recorded" }>,
): boolean {
	const { countsAgainst, forLater } = event.details;
	return countsAgainst === undefined && forLater === undefined;
}

// Without the ids of the runs, which the feed does not show.
function recordedEntry(
	event: Extract<RecordedEvent, { kind: "finding-recorded" }>,
): FeedEntry {
	const { text, foundBy, countsAgainst, forLater } = event.details;
	return {
		...itemEntry(event, event.kind),
		text,
		foundBy,
		countsAgainst,
		...(forLater === undefined ? {} : { forLater }),
	};
}

// Each finding's text and who found it, by its work item and number, withdrawn
// ones too. Findings are numbered from 1 within their work item, in the order
// recorded.
function foundTextsIn(
	events: readonly RecordedEvent[],
): ReadonlyMap<string, FoundText> {
	const found = new Map<string, FoundText>();
	const counts = new Map<string, number>();
	for (const event of events) {
		if (event.kind === "finding-recorded") {
			const { item, text, foundBy } = event.details;
			const number = (counts.get(item) ?? 0) + 1;
			counts.set(item, number);
			found.set(findingKey({ item, number }), { text, foundBy });
		}
	}
	return found;
}

// Each question's session, by the question's number.
function askedByIn(
	events: readonly RecordedEvent[],
): ReadonlyMap<number, number> {
	const askedBy = new Map<number, number>();
	for (const event of events) {
		if (event.kind === "question-asked" && event.actor.kind === "session") {
			askedBy.set(event.details.question, event.actor.session);
		}
	}
	return askedBy;
}

function findingKey({ item, number }: FindingNamed): string {
	return `${item}#${number}`;
}

// Of the fields given and in their order, those the edit's details hold,
// whatever order the edit named them in.
function changedBy<Field extends EditableField>(
	fields: readonly Field[],
	details: object,
): Field[] {
	return fields.filter((field) => field in details);
}

function whatCreated(kind: WorkItemKind): FeedWhat {
	return kind === "defect" ? "defect-filed" : "item-created";
}

export function sessionEntry(event: RecordedEvent, what: FeedWhat): FeedEntry {
	const { actor } = event;
	const by = actor.kind === "session" ? { session: actor.session } : {};
	return { at: event.at, what, ...by };
}

function itemEntry(event: ItemEvent, what: FeedWhat): FeedEntry {
	return { ...sessionEntry(event, what), item: event.details.item };
}

function sliceEntry(event: SliceEvent): FeedEntry {
	return { ...sessionEntry(event, event.kind), slice: event.details.slice };
}

function epicEntry(event: EpicEvent): FeedEntry {
	return { ...sessionEntry(event, event.kind), epic: event.details.epic };
}

export function stateSetEntry(
	event: Extract<RecordedEvent, { kind: "suggestion-state-set" }>,
): FeedEntry {
	return { ...sessionEntry(event, event.kind), ...event.details };
}

// The counts alone, not the list of the findings sorted.
export function sortingEntry(
	event: Extract<RecordedEvent, { kind: "findings-sorted" }>,
): FeedEntry {
	const { findings } = event.details;
	return {
		...sessionEntry(event, event.kind),
		findingCount: findings.length,
		kindCount: new Set(findings.map(({ kind }) => kind)).size,
	};
}

// Without the retrospective that made it and its kind, which the feed does
// not show.
export function suggestionMadeEntry(
	event: Extract<RecordedEvent, { kind: "suggestion-made" }>,
): FeedEntry {
	const { suggestion, text } = event.details;
	return { ...sessionEntry(event, event.kind), suggestion, text };
}

// Without its work item, so that a question is never the last thing that
// happened to it, and without its options.
function askedEntry(
	event: Extract<RecordedEvent, { kind: "question-asked" }>,
): FeedEntry {
	const { question, text } = event.details;
	return { ...sessionEntry(event, event.kind), question, text };
}

// With its work item, so that the line shows the work item's title and place
// as they are now.
function messageEntry(
	event: Extract<RecordedEvent, { kind: "message-sent" }>,
): FeedEntry {
	const { message, item, text } = event.details;
	return {
		...sessionEntry(event, event.kind),
		messageNumber: message,
		...(item === undefined ? {} : { item }),
		text,
	};
}

// By the worktree's name, without its branch and commits, which the feed does
// not show. A removal has no steps.
function worktreeEntry(event: RecordedEvent & WorktreeChange): FeedEntry {
	const { name, where } = event.details;
	const steps = "steps" in event.details ? { steps: event.details.steps } : {};
	return {
		...sessionEntry(event, event.kind),
		worktree: name,
		...steps,
		...(where === undefined ? {} : { where }),
	};
}

// Its session is the question's, wherever the answer was given.
function answeredEntry(
	event: Extract<RecordedEvent, { kind: "question-answered" }>,
	askedBy: ReadonlyMap<number, number>,
): FeedEntry {
	const { question, answer, where } = event.details;
	const session = askedBy.get(question);
	return {
		at: event.at,
		what: event.kind,
		...(session === undefined ? {} : { session }),
		question,
		answer,
		where,
	};
}

// At the time Claude Code made the report, not when it arrived.
function subAgentFinishedEntry(
	event: Extract<RecordedEvent, { kind: "sub-agent-finished" }>,
): FeedEntry {
	const { madeAt, subAgentId, subAgentType } = event.details;
	return {
		...sessionEntry(event, "sub-agent-finished"),
		at: Temporal.Instant.from(madeAt),
		subAgentId,
		subAgentType,
	};
}

// A session's main run has no sub-agent, and so no entry.
function subAgentStartedEntries(run: RunAsRead): FeedEntry[] {
	const { session, subAgentId, subAgentType } = run;
	const startedAt = run.startedAgainAt ?? run.startedAt;
	if (subAgentId === undefined) {
		return [];
	}
	return [
		{
			at: startedAt,
			what: "sub-agent-started",
			session,
			subAgentId,
			...(subAgentType === undefined ? {} : { subAgentType }),
		},
	];
}
