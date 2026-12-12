import type { Hono } from "hono";
import { z } from "zod";
import type { Archive } from "../record/archive.ts";
import { sessionNumber } from "./fields.ts";
import { takes } from "./named-input.ts";
import type { PortalEnv } from "./portal-env.ts";
import type { WorkItemChanges } from "./work-item-changes.ts";

const Archiving = z.object({ session: sessionNumber.optional() });

// The addresses that archive a work item and bring it back.
export class ArchiveAddresses {
	readonly #archive: Archive;
	readonly #changes: WorkItemChanges;

	constructor(archive: Archive, changes: WorkItemChanges) {
		this.#archive = archive;
		this.#changes = changes;
	}

	addTo(api: Hono<PortalEnv>): void {
		const itemPath = "/projects/:project/items/:item";
		api.post(`${itemPath}/archive`, takes({ body: Archiving }), (context) =>
			this.#changes.serve(context, {
				body: Archiving,
				apply: ({ item, actor }) => this.#archive.archiveWorkItem(item, actor),
			}),
		);
		api.post(`${itemPath}/restore`, takes({ body: Archiving }), (context) =>
			this.#changes.serve(context, {
				body: Archiving,
				apply: ({ item, actor }) => this.#archive.restoreWorkItem(item, actor),
			}),
		);
	}
}
