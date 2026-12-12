import type { Context, Hono } from "hono";
import { LogsBatch } from "../telemetry/logs-batch.ts";
import { reportsIn } from "../telemetry/reports-in.ts";
import { readBody } from "./input.ts";
import { takes } from "./named-input.ts";
import type { PortalEnv } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import type { ReportLines } from "./report-lines.ts";

// Where Claude Code sends its telemetry. It adds /v1/logs to the address it is
// given, so this sits at the portal's root.
export class TelemetryAddress {
	readonly #record: PortalRecord;
	readonly #reportLines: ReportLines;

	constructor(record: PortalRecord, reportLines: ReportLines) {
		this.#record = record;
		this.#reportLines = reportLines;
	}

	addTo(app: Hono<PortalEnv>): void {
		app.post("/v1/logs", takes({ body: LogsBatch }), (context) =>
			this.#take(context),
		);
	}

	// Answered the same whatever was dropped, so that Claude Code never sends a
	// batch twice.
	async #take(context: Context<PortalEnv>): Promise<Response> {
		const batch = await readBody(context, LogsBatch);
		this.#reportLines.log(this.#record.reports.take(reportsIn(batch)));
		return context.json({});
	}
}
