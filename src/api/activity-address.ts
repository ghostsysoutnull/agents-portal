import type { Hono } from "hono";
import type { Claim } from "../record/claims.ts";
import { answer } from "./came-back.ts";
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

	// Oldest first, each with its runs and the work item it holds.
	#liveSessions(project: string) {
		const claims = this.#record.claims.getHeld(project);
		return this.#record.sessions
			.getAll(project)
			.filter(({ state }) => state === "live")
			.map((session) => ({
				session,
				runs: this.#record.runs
					.getOf(project, session.number)
					.map(runOfSessionAnswer),
				...this.#heldAnswer(
					claims.find((claim) => claim.session === session.number),
				),
			}));
	}

	#heldAnswer(claim?: Claim): object {
		if (claim === undefined) {
			return {};
		}
		const item = this.#record.workItems.get(claim.item);
		return { item, heldSince: claim.beganAt };
	}
}
