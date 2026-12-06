import type { Hono } from "hono";
import { z } from "zod";
import type { Actor } from "../record/event.ts";
import { actorFor } from "./actors.ts";
import { answer } from "./came-back.ts";
import { sessionNumber } from "./fields.ts";
import { readBody } from "./input.ts";
import type { PortalEnv, WorkItemContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import {
	getWorkItemInProject,
	recordSignOfLifeIfNamed,
} from "./work-item-addresses.ts";

const Archiving = z.object({ session: sessionNumber.optional() });

// What one of the two addresses does to the work item, by its id.
type ArchivingAction = (item: string, actor: Actor) => void;

// The addresses that archive a work item and bring it back.
export class ArchiveAddresses {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(api: Hono<PortalEnv>): void {
		const item = "/projects/:project/items/:item";
		const { archive } = this.#record;
		api.post(`${item}/archive`, (context) =>
			this.#act(context, (id, actor) => archive.archiveWorkItem(id, actor)),
		);
		api.post(`${item}/restore`, (context) =>
			this.#act(context, (id, actor) => archive.restoreWorkItem(id, actor)),
		);
	}

	// Answers with the work item as it is after the action.
	async #act(
		context: WorkItemContext,
		action: ArchivingAction,
	): Promise<Response> {
		const { session } = await readBody(context, Archiving);
		recordSignOfLifeIfNamed(context, this.#record, session);
		const { id } = getWorkItemInProject(this.#record, context.req.param());
		action(id, actorFor(session));
		return answer(context, { item: this.#record.workItems.get(id) });
	}
}
