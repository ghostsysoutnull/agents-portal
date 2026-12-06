import type { Hono } from "hono";
import { answer } from "./came-back.ts";
import { liveSessionsOf } from "./live-sessions.ts";
import { sliceAndEpicOf } from "./number-and-title.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { runOfSessionAnswer } from "./run-answers.ts";

// What is happening in a project now, as the Activity page shows it. Reading
// it is a sign of life of no session.
export class ActivityAddress {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(api: Hono<PortalEnv>): void {
		api.get("/projects/:project/activity", (context) => this.#get(context));
	}

	#get(context: ProjectContext): Response {
		const project = context.req.param("project");
		const feed = this.#record.activityFeed.getOf(project);
		return answer(context, {
			asOf: this.#record.log.now(),
			sessions: this.#liveSessions(project),
			deadSessions: this.#record.briefings.get(project).deadSessions,
			feed,
		});
	}

	// Oldest first, each with its runs, the work item it holds and where that
	// work item is.
	#liveSessions(project: string) {
		return liveSessionsOf(this.#record, project).map((live) => ({
			...live,
			...(live.item === undefined
				? {}
				: sliceAndEpicOf(this.#record, live.item)),
			runs: this.#record.runs
				.getOf(project, live.session.number)
				.map(runOfSessionAnswer),
		}));
	}
}
