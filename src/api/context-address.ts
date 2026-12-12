import type { Context, Hono } from "hono";
import { z } from "zod";
import { text } from "./fields.ts";
import { readBody } from "./input.ts";
import { takes } from "./named-input.ts";
import type { PortalEnv } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";

const ContextBody = z.object({
	claudeCodeSessionId: text,
	usedPercentage: z.number().min(0),
});

// Where the status line script of the machine sends the share of the context
// a Claude Code session has used. The script runs every few seconds, for every
// Claude Code session of the machine: a valid share is answered alike whether
// it was recorded or not, and is logged only when it was.
export class ContextAddress {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(api: Hono<PortalEnv>): void {
		api.post("/context", takes({ body: ContextBody }), (context) =>
			this.#post(context),
		);
	}

	async #post(context: Context<PortalEnv>): Promise<Response> {
		const share = await readBody(context, ContextBody);
		const events = this.#record.sessionContexts.draftShare(share);
		if (events.length === 0) {
			context.set("isNothingRecorded", true);
		}
		this.#record.log.addAll(events);
		return context.json({});
	}
}
