import type { FeedEntry } from "../record/activity-feed.ts";
import type { Claim } from "../record/claims.ts";
import type { GroupField } from "../record/groupings.ts";
import type { Group } from "../record/groups.ts";
import type { Question } from "../record/questions.ts";
import type { WorkItem } from "../record/work-items.ts";
import { numberAndTitle } from "./number-and-title.ts";
import type { PortalRecord } from "./portal-record.ts";
import type { SessionNames } from "./session-names.ts";

// What the feed and the work are read with: the questions that wait, read by
// the caller who answers with them too, and the names of the sessions.
export type WorkReading = {
	readonly waiting: readonly Question[];
	readonly names: SessionNames;
};

// The reading with every work item of the project, read once by the caller.
type ProjectWorkReading = WorkReading & {
	readonly workItems: readonly WorkItem[];
};

// The claims held now, by the id of the work item each holds.
type HeldClaims = ReadonlyMap<string, Claim>;

// The slices and the epics of a project, each by its number.
type GroupsByNumber = {
	readonly slices: ReadonlyMap<number, Group>;
	readonly epics: ReadonlyMap<number, Group>;
};

// The feed of a project and its work as the Activity page shows it: the work
// items under way, those finished today and how many are open. Each session
// is named beside its number.
export function feedAndWorkOf(
	record: PortalRecord,
	project: string,
	reading: WorkReading,
) {
	const workItems = record.workItems.getAll(project);
	const { feed, started, groups } = feedAndStartedRead(record, project, {
		...reading,
		workItems,
	});
	return {
		feed,
		work: {
			started,
			doneToday: record.workItems
				.getDoneToday(project)
				.map(({ doneAt, ...done }) => ({ ...listed(done, groups), doneAt })),
			open: workItems.filter(({ status }) => status === "open").length,
		},
	};
}

// The feed of a project and its work items under way, as the Activity page
// shows them, without those finished today or how many are open.
export function feedAndStartedOf(
	record: PortalRecord,
	project: string,
	reading: WorkReading,
) {
	const { feed, started } = feedAndStartedRead(record, project, {
		...reading,
		workItems: record.workItems.getAll(project),
	});
	return { feed, started };
}

// The page asks every 5 seconds and each read goes through the whole log, so
// each group is read once for the answer, never once for each work item.
function feedAndStartedRead(
	record: PortalRecord,
	project: string,
	{ waiting, names, workItems }: ProjectWorkReading,
) {
	const started = inOrderOfWork(
		workItems.filter(({ status }) => status === "started"),
		heldClaimsOf(record, project),
	);
	const { feed, last } = record.activityFeed.getWithLastOf(
		project,
		started.map(({ id }) => id),
	);
	const groups = groupsOf(record, project);
	const waitingBySession = new Map(
		waiting.map((question) => [question.session, question]),
	);
	return {
		feed: feed.map((entry) => names.withSessionName(entry)),
		started: started.map((workItem) =>
			startedAnswer(workItem, { groups, last, waitingBySession, names }),
		),
		groups,
	};
}

// What a started work item is answered with, besides itself. A session has
// at most one question that waits.
type StartedReading = {
	readonly groups: GroupsByNumber;
	readonly last: ReadonlyMap<string, FeedEntry>;
	readonly waitingBySession: ReadonlyMap<number, Question>;
	readonly names: SessionNames;
};

function startedAnswer(
	workItem: StartedWorkItem,
	{ groups, last, waitingBySession, names }: StartedReading,
) {
	return {
		...listed(workItem, groups),
		...names.withHeldByName(heldOf(workItem)),
		...waitingOf(workItem, waitingBySession),
		last: names.withSessionName(lastOf(workItem, last)),
	};
}

function heldClaimsOf(record: PortalRecord, project: string): HeldClaims {
	return new Map(
		record.claims.getHeld(project).map((claim) => [claim.item, claim]),
	);
}

// A started work item and the claim that holds it, if one does.
type StartedWorkItem = WorkItem & { readonly claim?: Claim };

// The held first, by the number of the session that holds each, lowest
// first; then the rest, in the order created.
function inOrderOfWork(
	started: readonly WorkItem[],
	claims: HeldClaims,
): StartedWorkItem[] {
	const withClaims = started.map((workItem): StartedWorkItem => {
		const claim = claims.get(workItem.id);
		return claim === undefined ? workItem : { ...workItem, claim };
	});
	const held = withClaims.filter(({ claim }) => claim !== undefined);
	return [
		...held.sort((one, other) => sessionOf(one) - sessionOf(other)),
		...withClaims.filter(({ claim }) => claim === undefined),
	];
}

function sessionOf({ claim }: StartedWorkItem): number {
	return claim?.session ?? 0;
}

function heldOf({ claim }: StartedWorkItem): {
	readonly heldBy?: number;
	readonly heldSince?: Temporal.Instant;
} {
	return claim === undefined
		? {}
		: { heldBy: claim.session, heldSince: claim.beganAt };
}

// The question its holding session waits on, if it waits.
function waitingOf(
	{ claim }: StartedWorkItem,
	waitingBySession: ReadonlyMap<number, Question>,
): object {
	const question =
		claim === undefined ? undefined : waitingBySession.get(claim.session);
	return question === undefined
		? {}
		: { question: { number: question.number, askedAt: question.askedAt } };
}

// A started work item was claimed, and its claim is an entry of the feed, so
// a work item with none is a fault of the portal.
function lastOf(
	{ id }: WorkItem,
	last: ReadonlyMap<string, FeedEntry>,
): FeedEntry {
	const entry = last.get(id);
	if (entry === undefined) {
		throw new Error(
			`The started work item ${id} has no entry in the feed, though its claim should be one.`,
		);
	}
	return entry;
}

function groupsOf(record: PortalRecord, project: string): GroupsByNumber {
	return {
		slices: byNumber(record.slices.getAllWithArchived(project)),
		epics: byNumber(record.epics.getAllWithArchived(project)),
	};
}

function byNumber(groups: readonly Group[]): ReadonlyMap<number, Group> {
	return new Map(groups.map((group) => [group.number, group]));
}

// Without its description and its status, and with its slice and its epic
// named by their numbers and their titles, each only if it is in one.
function listed(workItem: WorkItem, { slices, epics }: GroupsByNumber) {
	const { id, kind, title } = workItem;
	return {
		id,
		kind,
		title,
		...groupOf("slice", workItem.slice, slices),
		...groupOf("epic", workItem.epic, epics),
	};
}

function groupOf(
	key: GroupField,
	number: number | undefined,
	groups: ReadonlyMap<number, Group>,
): object {
	const group = number === undefined ? undefined : groups.get(number);
	return group === undefined ? {} : { [key]: numberAndTitle(group) };
}
