import type { Hono } from "hono";
import { z } from "zod";
import type { Handoff } from "../record/handoffs.ts";
import { answer, recordSignOfLife } from "./came-back.ts";
import { cause, sessionNumberText, text, workItemId } from "./fields.ts";
import { parseInput, readBody } from "./input.ts";
import type {
	PortalEnv,
	ProjectContext,
	SessionContext,
} from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { runOfSessionAnswer, unassignedAnswer } from "./run-answers.ts";

const SessionParam = z.object({ session: sessionNumberText });

const NewHandoff = z.object({
	done: z.string(),
	left: z.string(),
	learned: z.string(),
	itemsDone: z.array(z.object({ item: workItemId, cause: cause.optional() })),
	itemsLeft: z.array(z.object({ item: workItemId, text })),
});

// The addresses of a project's sessions, and the handoff that ends one.
export class SessionAddresses {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(api: Hono<PortalEnv>): void {
		const session = "/projects/:project/sessions/:session";
		api.get("/projects/:project/sessions", (context) => this.#getAll(context));
		api.get(session, (context) => this.#get(context));
		api.post(`${session}/handoff`, (context) => this.#handOff(context));
	}

	#getAll(context: ProjectContext): Response {
		const sessions = this.#record.sessions.getAll(context.req.param("project"));
		return answer(context, { sessions });
	}

	#get(context: SessionContext): Response {
		const project = context.req.param("project");
		const session = this.#record.sessions.get(project, sessionIn(context));
		const claim = this.#record.claims
			.getHeld(project)
			.find((held) => held.session === session.number);
		const handoff = this.#findHandoff(project, session.number);
		const runs = this.#record.runs.getOf(project, session.number);
		return answer(context, {
			session,
			runs: runs.map(runOfSessionAnswer),
			unassigned: unassignedAnswer(runs),
			time: this.#record.times.getOfSession(project, session.number),
			...(claim === undefined
				? {}
				: { item: this.#record.workItems.get(claim.item) }),
			...(handoff === undefined ? {} : { handoff }),
		});
	}

	async #handOff(context: SessionContext): Promise<Response> {
		const project = context.req.param("project");
		const session = sessionIn(context);
		const handoff = await readBody(context, NewHandoff);
		recordSignOfLife(context, this.#record.signsOfLife, { project, session });
		this.#record.handoffs.record({ project, session, ...handoff });
		return answer(context, { handoff: this.#findHandoff(project, session) });
	}

	#findHandoff(project: string, session: number): Handoff | undefined {
		return this.#record.handoffs
			.getAll(project)
			.find((handoff) => handoff.session === session);
	}
}

function sessionIn(context: SessionContext): number {
	return parseInput(SessionParam, context.req.param()).session;
}
