import type { Hono } from "hono";
import { STEP_SECONDS } from "../record/report-steps.ts";
import { SPENDING_SECONDS } from "../record/spending-reading.ts";
import { answer } from "./came-back.ts";
import { takes } from "./named-input.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import {
	projectTimelineOf,
	readTimelineMinutes,
	TimelineQuery,
} from "./project-timeline.ts";

// The last minutes of a project's live sessions, step by step, as the
// Activity page shows them. Reading it adds no event.
export class TimelineAddress {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(api: Hono<PortalEnv>): void {
		api.get(
			"/projects/:project/timeline",
			takes({ query: TimelineQuery }),
			(context) => this.#get(context),
		);
	}

	#get(context: ProjectContext): Response {
		const minutes = readTimelineMinutes(context);
		const project = context.req.param("project");
		const { asOf, from, spending, sessions } = projectTimelineOf(this.#record, {
			project,
			minutes,
		});
		return answer(context, {
			asOf,
			minutes,
			from,
			stepSeconds: STEP_SECONDS,
			spending: { seconds: SPENDING_SECONDS, ...spending },
			sessions,
		});
	}
}
