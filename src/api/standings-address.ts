import type { Context, Hono } from "hono";
import { countByStatus } from "../record/count-by-status.ts";
import type { Project } from "../record/projects.ts";
import type { WorkItem } from "../record/work-items.ts";
import { answer } from "./came-back.ts";
import type { PortalEnv } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { sessionNamesOf } from "./session-names.ts";

// Every project with where it stands, in the order they were created, as the
// Projects page shows it. For each project it reads the work items, the
// sessions and the handoffs, and nothing of the briefing's claims and dead
// sessions: the page shows only how many of each.
export class StandingsAddress {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(api: Hono<PortalEnv>): void {
		api.get("/standings", (context) => this.#get(context));
	}

	#get(context: Context<PortalEnv>): Response {
		const { log, projects } = this.#record;
		return answer(context, {
			asOf: log.now(),
			projects: projects.getAll().map((project) => this.#standingOf(project)),
		});
	}

	#standingOf({ key, name }: Project) {
		const workItems = this.#record.workItems.getAll(key);
		const lastHandoff = this.#record.handoffs.getAll(key)[0];
		return {
			key,
			name,
			counts: countByStatus(workItems),
			openDefects: countOpenDefects(workItems),
			liveSessions: this.#countLiveSessions(key),
			...(lastHandoff === undefined
				? {}
				: {
						lastHandoff: sessionNamesOf(this.#record, key).withSessionName({
							session: lastHandoff.session,
							at: lastHandoff.at,
						}),
					}),
		};
	}

	#countLiveSessions(project: string): number {
		return this.#record.sessions
			.getAll(project)
			.filter(({ state }) => state === "live").length;
	}
}

// Open or started: the archived and the done are not counted.
function countOpenDefects(workItems: readonly WorkItem[]): number {
	return workItems.filter(
		({ kind, status }) =>
			kind === "defect" && (status === "open" || status === "started"),
	).length;
}
