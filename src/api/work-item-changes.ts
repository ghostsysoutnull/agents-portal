import type { z } from "zod";
import type { Actor } from "../record/event.ts";
import { actorFor } from "./actors.ts";
import { answer } from "./came-back.ts";
import { readBody } from "./input.ts";
import type { WorkItemContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import {
	getWorkItemInProject,
	recordSignOfLifeIfNamed,
} from "./work-item-addresses.ts";

// A body that takes the session or leaves it: with it the session is who
// changes the work item, without it an API caller is.
type NamingSession = { readonly session?: number };

// What a change is applied to: the work item the address names, the body it
// took, and who changes it.
export type ChangeOfWorkItem<Body> = {
	readonly item: string;
	readonly body: Body;
	readonly actor: Actor;
};

// What one address takes in its body, and what it does to the work item.
export type WorkItemChange<Body extends NamingSession> = {
	readonly body: z.ZodType<Body>;
	readonly apply: (change: ChangeOfWorkItem<Body>) => void;
};

// The steps of every address that changes the work item it names and answers
// with it alone: the body, the session's sign of life, the work item, the
// change. A refusal of the body comes before the sign of life, and one of the
// record after it.
export class WorkItemChanges {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	async serve<Body extends NamingSession>(
		context: WorkItemContext,
		change: WorkItemChange<Body>,
	): Promise<Response> {
		const body = await readBody(context, change.body);
		recordSignOfLifeIfNamed(context, this.#record, body.session);
		const { id } = getWorkItemInProject(this.#record, context.req.param());
		change.apply({ item: id, body, actor: actorFor(body.session) });
		return answer(context, { item: this.#record.workItems.get(id) });
	}
}
