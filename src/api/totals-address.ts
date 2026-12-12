import type { Hono } from "hono";
import { z } from "zod";
import { answer } from "./came-back.ts";
import { readQuery } from "./input.ts";
import { takes } from "./named-input.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";

// Everything, or the last 7 or 30 days.
const TotalsQuery = z.object({
	days: z.enum(["7", "30"]).transform(Number).optional(),
});

// A project's cost, time and defects, as the Quality page shows them.
export class TotalsAddress {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(api: Hono<PortalEnv>): void {
		api.get(
			"/projects/:project/totals",
			takes({ query: TotalsQuery }),
			(context) => this.#get(context),
		);
	}

	#get(context: ProjectContext): Response {
		const project = context.req.param("project");
		const { days } = readQuery(context, TotalsQuery);
		const totals =
			days === undefined
				? this.#record.totals.getOf(project)
				: this.#record.totals.getOfLastDays(project, days);
		return answer(context, totals);
	}
}
