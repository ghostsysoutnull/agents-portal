import type { Context, Hono } from "hono";
import { LogsBatch } from "../telemetry/logs-batch.ts";
import { reportsIn } from "../telemetry/reports-in.ts";
import { readBody } from "./input.ts";
import type { PortalEnv } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";

// Where Claude Code sends its telemetry. It adds /v1/logs to the address it is
// given, so this sits at the portal's root.
export class TelemetryAddress {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(app: Hono<PortalEnv>): void {
		app.post("/v1/logs", (context) => this.#take(context));
	}

	// Answered the same whatever was dropped, so that Claude Code never sends a
	// batch twice.
	async #take(context: Context<PortalEnv>): Promise<Response> {
		const batch = await readBody(context, LogsBatch);
		this.#record.reports.take(reportsIn(batch));
		return context.json({});
	}
}
