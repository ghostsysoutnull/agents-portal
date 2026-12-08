import type { Hono } from "hono";
import { z } from "zod";
import { cause, sessionNumber } from "./fields.ts";
import type { PortalEnv } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import type { WorkItemChanges } from "./work-item-changes.ts";

const Release = z.object({ session: sessionNumber.optional() });

const NewCause = z.object({ cause, session: sessionNumber.optional() });

// The addresses that put the record right: one ends a claim by hand, the
// other records or corrects the cause of a done defect.
export class CorrectionAddresses {
	readonly #record: Pick<PortalRecord, "claims" | "workItems">;
	readonly #changes: WorkItemChanges;

	constructor(
		record: Pick<PortalRecord, "claims" | "workItems">,
		changes: WorkItemChanges,
	) {
		this.#record = record;
		this.#changes = changes;
	}

	addTo(api: Hono<PortalEnv>): void {
		const itemPath = "/projects/:project/items/:item";
		const { claims, workItems } = this.#record;
		api.post(`${itemPath}/release`, (context) =>
			this.#changes.serve(context, {
				body: Release,
				apply: ({ item, actor }) => claims.release(item, actor),
			}),
		);
		api.post(`${itemPath}/cause`, (context) =>
			this.#changes.serve(context, {
				body: NewCause,
				apply: ({ item, body, actor }) =>
					workItems.recordCause({ item, cause: body.cause }, actor),
			}),
		);
	}
}
