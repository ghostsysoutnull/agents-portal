import type { Context, Hono } from "hono";
import { z } from "zod";
import type { FindingNamed } from "../record/event.ts";
import { UnknownFindingError } from "../record/unknown-finding-error.ts";
import { actorFor } from "./actors.ts";
import { answer } from "./came-back.ts";
import { sessionNumber, WHOLE_NUMBER_FROM_ONE } from "./fields.ts";
import { readBody } from "./input.ts";
import { takes } from "./named-input.ts";
import type { PortalEnv, WorkItemContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import {
	getWorkItemInProject,
	recordSignOfLifeIfNamed,
} from "./work-item-addresses.ts";

// Only the types are checked here, before the sign of life. What fits a
// finding is the record's to judge, after it.
const NewFinding = z.object({
	foundBy: z.string(),
	text: z.string(),
	countsAgainst: z.string().optional(),
	rejected: z.boolean().optional(),
	forLater: z.string().optional(),
	foundByRun: z.string().optional(),
	countsAgainstRun: z.string().optional(),
	session: sessionNumber.optional(),
});

const FindingChange = z.object({ session: sessionNumber.optional() });

type FindingContext = Context<
	PortalEnv,
	"/projects/:project/items/:item/findings/:number"
>;

// The addresses that record a work item's findings, reject them and withdraw
// them.
export class FindingAddresses {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(api: Hono<PortalEnv>): void {
		const item = "/projects/:project/items/:item";
		const finding = `${item}/findings/:number`;
		api.post(`${item}/finding`, takes({ body: NewFinding }), (context) =>
			this.#recordFinding(context),
		);
		api.post(`${finding}/reject`, takes({ body: FindingChange }), (context) =>
			this.#reject(context),
		);
		api.post(`${finding}/withdraw`, takes({ body: FindingChange }), (context) =>
			this.#withdraw(context),
		);
	}

	async #recordFinding(context: WorkItemContext): Promise<Response> {
		const { session, ...finding } = await readBody(context, NewFinding);
		recordSignOfLifeIfNamed(context, this.#record, session);
		const { id } = getWorkItemInProject(this.#record, context.req.param());
		const recorded = this.#record.findings.record(
			{ item: id, ...finding },
			actorFor(session),
		);
		return answer(context, {
			...this.#readWithFindings(id),
			finding: recorded,
		});
	}

	async #reject(context: FindingContext): Promise<Response> {
		const { session } = await readBody(context, FindingChange);
		recordSignOfLifeIfNamed(context, this.#record, session);
		const named = this.#getNamed(context);
		this.#record.findings.reject(named, actorFor(session));
		return answer(context, this.#readWithFindings(named.item));
	}

	async #withdraw(context: FindingContext): Promise<Response> {
		const { session } = await readBody(context, FindingChange);
		recordSignOfLifeIfNamed(context, this.#record, session);
		const named = this.#getNamed(context);
		this.#record.findings.withdraw(named, actorFor(session));
		return answer(context, this.#readWithFindings(named.item));
	}

	// A number that is not a whole number from 1 names no finding, as one the
	// work item does not have.
	#getNamed(context: FindingContext): FindingNamed {
		const { id } = getWorkItemInProject(this.#record, context.req.param());
		const number = context.req.param("number");
		if (!WHOLE_NUMBER_FROM_ONE.test(number)) {
			throw new UnknownFindingError(id, number);
		}
		return { item: id, number: Number(number) };
	}

	// The work item with its notes and its findings, as every write here
	// answers it.
	#readWithFindings(id: string): object {
		const { workItems, notes, findings } = this.#record;
		return {
			item: workItems.get(id),
			notes: notes.getAll(id),
			findings: findings.getAll(id),
		};
	}
}
