import {
	type Briefing,
	type BriefingItem,
	openItemsOf,
	toBriefingItem,
} from "../record/briefings.ts";
import { countByStatus } from "../record/count-by-status.ts";
import type { Standing } from "../record/standings.ts";
import type { TitledThing } from "../record/titled-things.ts";
import type { WorkItem } from "../record/work-items.ts";
import { liveSessionsOf } from "./live-sessions.ts";
import type { PortalRecord } from "./portal-record.ts";

const RECENTLY_DONE_SHOWN = 10;
const RECENT_SESSIONS_SHOWN = 20;

// The number of the slice each work item is in, by its id. A work item in no
// slice is not in it.
type SliceOfWorkItem = ReadonlyMap<string, number>;

// Where a project stands, as the Project page shows it: the briefing an agent
// gets, with nothing cut short and each work item with its slice, the
// project's slices and epics, the recent work and sessions, and the commits
// not pushed.
export class ProjectStanding {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	getOf(project: string) {
		const workItems = this.#record.workItems.getAll(project);
		const briefing = this.#record.briefings.get(project);
		const { lastHandoff } = briefing;
		const inSlice = withSliceFrom(slicesOfWorkItems(workItems));
		const commitsNotPushed = this.#record.commits.findNotPushed(project);
		return {
			counts: countByStatus(workItems),
			asOf: this.#record.log.now(),
			sessions: liveSessionsOf(this.#record, project),
			deadSessions: briefing.deadSessions,
			...(lastHandoff === undefined ? {} : { lastHandoff }),
			slices: this.#slicesOf(project),
			epics: this.#epicsOf(project),
			startedItems: startedItemsOf(briefing).map(inSlice),
			openItems: openItemsOf(workItems).map(inSlice),
			recentlyDone: this.#record.workItems
				.getLastDone(project, RECENTLY_DONE_SHOWN)
				.map((done) =>
					inSlice({ ...toBriefingItem(done), doneAt: done.doneAt }),
				),
			recentSessions: this.#record.recentSessions.getOf(
				project,
				RECENT_SESSIONS_SHOWN,
			),
			...(commitsNotPushed === undefined ? {} : { commitsNotPushed }),
		};
	}

	// In their order, each with how far it is and without its description.
	#slicesOf(project: string) {
		const { slices, sliceStandings } = this.#record;
		return summariesOf(slices.getAll(project), (slice) =>
			sliceStandings.getOf({ project, slice }),
		);
	}

	// In the order of their numbers, each with how far it is and without its
	// description.
	#epicsOf(project: string) {
		const { epics, epicStandings } = this.#record;
		return summariesOf(epics.getAll(project), (epic) =>
			epicStandings.getOf({ project, epic }),
		);
	}
}

function summariesOf(
	things: readonly TitledThing[],
	standingOf: (number: number) => Standing<string>,
) {
	return things.map(({ number, title }) => {
		const { state, counts } = standingOf(number);
		return { number, title, state, counts };
	});
}

// Each with the session that holds it, if one does.
function startedItemsOf({ startedItems, claims }: Briefing) {
	return startedItems.map((item) => {
		const heldBy = claims.find((claim) => claim.id === item.id)?.heldBy;
		return heldBy === undefined ? item : { ...item, heldBy };
	});
}

function slicesOfWorkItems(workItems: readonly WorkItem[]): SliceOfWorkItem {
	return new Map(
		workItems.flatMap(({ id, slice }) =>
			slice === undefined ? [] : [[id, slice] as const],
		),
	);
}

// The briefing's items have no slice, so the slice is added here, to the
// project's lists alone.
function withSliceFrom(sliceOf: SliceOfWorkItem) {
	return <Item extends BriefingItem>(item: Item) => {
		const slice = sliceOf.get(item.id);
		return slice === undefined ? item : { ...item, slice };
	};
}
