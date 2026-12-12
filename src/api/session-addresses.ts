import type { Hono } from "hono";
import { z } from "zod";
import type { Handoff } from "../record/handoffs.ts";
import { answer, recordSignOfLife } from "./came-back.ts";
import { cause, sessionNumberText, text, workItemId } from "./fields.ts";
import { parseInput, readBody } from "./input.ts";
import { takes } from "./named-input.ts";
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

const HandoffStart = z.object({});

const byteCount = z.int().nonnegative();

const MeasuredToolCall = z.object({
	tool: text,
	inputBytes: byteCount,
	resultBytes: byteCount,
});

// The addresses of a project's sessions, the start of a handoff, the handoff
// that ends one, and the measure of its calls of the MCP tools.
export class SessionAddresses {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(api: Hono<PortalEnv>): void {
		const session = "/projects/:project/sessions/:session";
		api.get("/projects/:project/sessions", (context) => this.#getAll(context));
		api.get(session, (context) => this.#get(context));
		api.post(
			`${session}/handing-off`,
			takes({ body: HandoffStart }),
			(context) => this.#startHandoff(context),
		);
		api.post(`${session}/handoff`, takes({ body: NewHandoff }), (context) =>
			this.#handOff(context),
		);
		api.post(
			`${session}/tool-call`,
			takes({ body: MeasuredToolCall }),
			(context) => this.#measure(context),
		);
	}

	// Each session with its cost and time among its own fields, so that a
	// reader finds every field of a session where it was.
	#getAll(context: ProjectContext): Response {
		const project = context.req.param("project");
		const sessions = this.#record.recentSessions.getAll(project);
		return answer(context, {
			asOf: this.#record.log.now(),
			project: this.#record.projects.get(project),
			sessions: sessions.map(({ session, ...spending }) => ({
				...session,
				...spending,
			})),
		});
	}

	#get(context: SessionContext): Response {
		const project = context.req.param("project");
		const session = this.#record.sessions.get(project, sessionIn(context));
		const handoff = this.#findHandoff(project, session.number);
		const runs = this.#record.runs.getOf(project, session.number);
		return answer(context, {
			asOf: this.#record.log.now(),
			session,
			runs: runs.map(runOfSessionAnswer),
			unassigned: unassignedAnswer(runs),
			claims: this.#claimsOf(project, session.number),
			time: this.#record.times.getOfSession(project, session.number),
			overhead: this.#record.toolCalls.getOverheadOf(project, session.number),
			namings: this.#record.sessions.getNamings(project, session.number),
			...this.#heldItemOf(project, session.number),
			...(handoff === undefined ? {} : { handoff }),
		});
	}

	// The work item the session holds now, when it holds one.
	#heldItemOf(project: string, session: number) {
		const claim = this.#record.claims
			.getHeld(project)
			.find((held) => held.session === session);
		return claim === undefined
			? {}
			: { item: this.#record.workItems.get(claim.item) };
	}

	// Each claim with the title its work item has now.
	#claimsOf(project: string, session: number) {
		return this.#record.claims
			.getOfSession(project, session)
			.map(({ item, beganAt, endedAt }) => ({
				item,
				title: this.#record.workItems.get(item).title,
				beganAt,
				...(endedAt === undefined ? {} : { endedAt }),
			}));
	}

	// Ordered as the handoff: the body first, then the sign of life.
	async #startHandoff(context: SessionContext): Promise<Response> {
		const project = context.req.param("project");
		const session = sessionIn(context);
		await readBody(context, HandoffStart);
		recordSignOfLife(context, this.#record.signsOfLife, { project, session });
		const handoffStartedAt = this.#record.handoffs.start({ project, session });
		return answer(context, { handoffStartedAt });
	}

	async #handOff(context: SessionContext): Promise<Response> {
		const project = context.req.param("project");
		const session = sessionIn(context);
		const handoff = await readBody(context, NewHandoff);
		recordSignOfLife(context, this.#record.signsOfLife, { project, session });
		this.#record.handoffs.record({ project, session, ...handoff });
		return answer(context, { handoff: this.#findHandoff(project, session) });
	}

	// Not a sign of life that refuses an ended session: the handoff's own tool
	// call is measured after the handoff.
	async #measure(context: SessionContext): Promise<Response> {
		const project = context.req.param("project");
		const session = sessionIn(context);
		const measured = await readBody(context, MeasuredToolCall);
		context.set("session", session);
		this.#record.toolCalls.measure({ project, session, ...measured });
		const overhead = this.#record.toolCalls.getOverheadOf(project, session);
		return answer(context, { overhead });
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
