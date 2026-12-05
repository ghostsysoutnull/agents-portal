import type { Context, Hono } from "hono";
import { z } from "zod";
import type { SliceStanding } from "../record/slice-standings.ts";
import type { Slice, SliceNamed } from "../record/slices.ts";
import { UnknownSliceError } from "../record/unknown-slice-error.ts";
import { actorFor } from "./actors.ts";
import { answer } from "./came-back.ts";
import {
	sessionNumber,
	sliceNumber,
	title,
	WHOLE_NUMBER_FROM_ONE,
} from "./fields.ts";
import { readBody } from "./input.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { recordSignOfLifeIfNamed } from "./work-item-addresses.ts";

const NewSlice = z.object({
	title,
	description: z.string(),
	session: sessionNumber.optional(),
});

const SliceEdit = z
	.object({
		title: title.optional(),
		description: z.string().optional(),
		session: sessionNumber.optional(),
	})
	.refine(
		({ title, description }) =>
			title !== undefined || description !== undefined,
		"an edit names at least one of title and description",
	);

// That it names every slice once is the record's to judge, after the sign of
// life.
const SliceOrder = z.object({
	slices: z.array(sliceNumber),
	session: sessionNumber.optional(),
});

type SliceContext = Context<PortalEnv, "/projects/:project/slices/:slice">;

// The addresses of a project's slices.
export class SliceAddresses {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(api: Hono<PortalEnv>): void {
		const slices = "/projects/:project/slices";
		api.get(slices, (context) => this.#getAll(context));
		api.post(slices, (context) => this.#create(context));
		api.get(`${slices}/:slice`, (context) => this.#get(context));
		api.post(`${slices}/:slice/edit`, (context) => this.#edit(context));
		api.post("/projects/:project/slice-order", (context) =>
			this.#setOrder(context),
		);
	}

	#getAll(context: ProjectContext): Response {
		const project = context.req.param("project");
		const slices = this.#record.slices
			.getAll(project)
			.map(({ number }) => this.#getWithState({ project, slice: number }));
		return answer(context, { slices });
	}

	async #create(context: ProjectContext): Promise<Response> {
		const { session, ...values } = await readBody(context, NewSlice);
		recordSignOfLifeIfNamed(context, this.#record, session);
		const project = context.req.param("project");
		const slice = this.#record.slices.create(
			{ project, ...values },
			actorFor(session),
		);
		return this.#answerWithSlice(context, { project, slice });
	}

	#get(context: SliceContext): Response {
		const named = this.#getNamed(context);
		const { slices, sliceStandings } = this.#record;
		const standing = sliceStandings.getOf(named);
		return answer(context, {
			asOf: this.#record.log.now(),
			slice: {
				...withState(slices.get(named), standing),
				history: slices.getHistory(named),
			},
			items: standing.workItems,
		});
	}

	async #edit(context: SliceContext): Promise<Response> {
		const { session, ...values } = await readBody(context, SliceEdit);
		recordSignOfLifeIfNamed(context, this.#record, session);
		const named = this.#getNamed(context);
		this.#record.slices.edit({ ...named, ...values }, actorFor(session));
		return this.#answerWithSlice(context, named);
	}

	async #setOrder(context: ProjectContext): Promise<Response> {
		const { session, slices } = await readBody(context, SliceOrder);
		recordSignOfLifeIfNamed(context, this.#record, session);
		const project = context.req.param("project");
		this.#record.slices.setOrder({ project, slices }, actorFor(session));
		return this.#getAll(context);
	}

	// The project is looked for first. A number that is not a whole number from
	// 1 names no slice, as one the project does not have.
	#getNamed(context: SliceContext): SliceNamed {
		const { key } = this.#record.projects.get(context.req.param("project"));
		const number = context.req.param("slice");
		if (!WHOLE_NUMBER_FROM_ONE.test(number)) {
			throw new UnknownSliceError(key, number);
		}
		return { project: key, slice: Number(number) };
	}

	#answerWithSlice(context: ProjectContext, named: SliceNamed): Response {
		return answer(context, { slice: this.#getWithState(named) });
	}

	#getWithState(named: SliceNamed): object {
		const { slices, sliceStandings } = this.#record;
		return withState(slices.get(named), sliceStandings.getOf(named));
	}
}

// The slice, its state and the counts of its work items by status.
function withState(slice: Slice, { state, counts }: SliceStanding): object {
	return { ...slice, state, counts };
}
