import type { BriefingClaim } from "../record/briefings.ts";
import { toBriefingItem } from "../record/briefings.ts";
import { countByStatus } from "../record/count-by-status.ts";
import type { StandingOf } from "../record/standings.ts";
import type { DoneWorkItem, WorkItem } from "../record/work-items.ts";
import { liveSessionsOf } from "./live-sessions.ts";
import { namedAmong } from "./number-and-title.ts";
import type { PortalRecord } from "./portal-record.ts";
import { repositoryWebOf } from "./repository-web.ts";

const RECENTLY_DONE_SHOWN = 10;
const RECENT_SESSIONS_SHOWN = 20;

// Where a project stands, as the Project page shows it: the briefing an agent
// gets, with nothing cut short and each work item with its slice, the
// project's slices and epics, the recent work and sessions, and the commits
// not pushed, and the repository's web address.
export class ProjectStanding {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	getOf(project: string) {
		const everyWorkItem = this.#record.workItems.getAllWithArchived(project);
		const workItems = everyWorkItem.filter(
			(workItem) => workItem.status !== "archived",
		);
		const briefing = this.#record.briefings.getWithoutOpenWork(project);
		const { lastHandoff } = briefing;
		const commitsNotPushed = this.#record.commits.findNotPushed(project);
		const lastDone = this.#record.workItems.getLastDone(
			project,
			RECENTLY_DONE_SHOWN,
		);
		return {
			counts: {
				...countByStatus(workItems),
				archived: everyWorkItem.length - workItems.length,
			},
			asOf: this.#record.log.now(),
			sessions: liveSessionsOf(this.#record, project),
			deadSessions: briefing.deadSessions,
			...(lastHandoff === undefined ? {} : { lastHandoff }),
			slices: this.#slicesOf(project),
			epics: this.#epicsOf(project),
			startedItems: startedItemsOf(workItems, briefing.claims),
			openItems: this.getOpenItemsOf(project),
			recentlyDone: lastDone.map(recentlyDoneRow),
			...this.#archivedSlicesOf(project, lastDone),
			recentSessions: this.#record.recentSessions.getOf(
				project,
				RECENT_SESSIONS_SHOWN,
			),
			...(commitsNotPushed === undefined ? {} : { commitsNotPushed }),
			...repositoryWebOf(this.#record, project),
		};
	}

	// In the order of the open work.
	getOpenItemsOf(project: string) {
		return this.#record.workItems.getOpen(project).map(listedWithSlice);
	}

	// The archived slices the work items are in, by their numbers and their
	// titles, in the order of their numbers. Absent when there is none.
	#archivedSlicesOf(project: string, workItems: readonly WorkItem[]) {
		const archivedSlices = namedAmong(
			this.#record.slices.getArchived(project),
			workItems.map(({ slice }) => slice),
		);
		return archivedSlices.length === 0 ? {} : { archivedSlices };
	}

	// Each with how far it is and without its description. The archived are
	// left out.
	#slicesOf(project: string) {
		return summariesOf(this.#record.sliceStandings.getAll(project));
	}

	#epicsOf(project: string) {
		return summariesOf(this.#record.epicStandings.getAll(project));
	}
}

function recentlyDoneRow({ doneAt, ...done }: DoneWorkItem) {
	return { ...listedWithSlice(done), doneAt };
}

function summariesOf(standings: readonly StandingOf<string>[]) {
	return standings.map(({ group, standing }) => ({
		number: group.number,
		title: group.title,
		state: standing.state,
		counts: standing.counts,
	}));
}

// In the order created, each with the session that holds it and its name, if
// one does.
function startedItemsOf(
	workItems: readonly WorkItem[],
	claims: readonly BriefingClaim[],
) {
	return workItems
		.filter((workItem) => workItem.status === "started")
		.map((workItem) => {
			const listed = listedWithSlice(workItem);
			const claim = claims.find((held) => held.id === workItem.id);
			return claim === undefined ? listed : { ...listed, ...holderOf(claim) };
		});
}

function holderOf({ heldBy, heldByName }: BriefingClaim) {
	return heldByName === undefined ? { heldBy } : { heldBy, heldByName };
}

// A work item as the project's lists have it: as the briefing has it, with
// its slice when it is in one. The briefing's own items have no slice.
function listedWithSlice({ slice, ...workItem }: WorkItem) {
	const listed = toBriefingItem(workItem);
	return slice === undefined ? listed : { ...listed, slice };
}
