import {
	type Briefing,
	openItemsOf,
	toBriefingItem,
} from "../record/briefings.ts";
import type { WorkItem } from "../record/work-items.ts";
import { WORK_ITEM_STATUSES } from "./fields.ts";
import { liveSessionsOf } from "./live-sessions.ts";
import type { PortalRecord } from "./portal-record.ts";

const RECENTLY_DONE_SHOWN = 10;
const RECENT_SESSIONS_SHOWN = 20;

// Where a project stands, as the Project page shows it: the briefing an agent
// gets, with nothing cut short, and the recent work and sessions.
export class ProjectStanding {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	getOf(project: string) {
		const workItems = this.#record.workItems.getAll(project);
		const briefing = this.#record.briefings.get(project);
		const { lastHandoff } = briefing;
		return {
			counts: countByStatus(workItems),
			asOf: this.#record.log.now(),
			sessions: liveSessionsOf(this.#record, project),
			deadSessions: briefing.deadSessions,
			...(lastHandoff === undefined ? {} : { lastHandoff }),
			startedItems: startedItemsOf(briefing),
			openItems: openItemsOf(workItems),
			recentlyDone: this.#record.workItems
				.getLastDone(project, RECENTLY_DONE_SHOWN)
				.map((done) => ({ ...toBriefingItem(done), doneAt: done.doneAt })),
			recentSessions: this.#record.recentSessions.getOf(
				project,
				RECENT_SESSIONS_SHOWN,
			),
		};
	}
}

function countByStatus(workItems: readonly WorkItem[]): object {
	return Object.fromEntries(
		WORK_ITEM_STATUSES.map((status) => [
			status,
			workItems.filter((workItem) => workItem.status === status).length,
		]),
	);
}

// Each with the session that holds it, if one does.
function startedItemsOf({ startedItems, claims }: Briefing) {
	return startedItems.map((item) => {
		const heldBy = claims.find((claim) => claim.id === item.id)?.heldBy;
		return heldBy === undefined ? item : { ...item, heldBy };
	});
}
