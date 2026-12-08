import type { Context, Hono } from "hono";
import { z } from "zod";
import { SLICE_KIND, type SliceNamed } from "../record/slices.ts";
import { actorFor } from "./actors.ts";
import { answer } from "./came-back.ts";
import { sessionNumber, sliceNumber } from "./fields.ts";
import { groupTitlesOf } from "./group-titles-of.ts";
import { readBody } from "./input.ts";
import { namedAmong } from "./number-and-title.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { repositoryWebOf } from "./repository-web.ts";
import { sessionNamesOf } from "./session-names.ts";
import {
	getAllWithState,
	getNamedInAddress,
	getWithState,
	readCreation,
	readEdit,
	type TitledReading,
	withState,
} from "./titled-addresses.ts";
import { recordSignOfLifeIfNamed } from "./work-item-addresses.ts";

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
	readonly #reading: TitledReading<SliceNamed>;

	constructor(record: PortalRecord) {
		this.#record = record;
		this.#reading = { things: record.slices, standings: record.sliceStandings };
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
		const slices = getAllWithState(this.#record.sliceStandings, project);
		return answer(context, { slices });
	}

	async #create(context: ProjectContext): Promise<Response> {
		const { values, actor } = await readCreation(context, this.#record);
		const slice = this.#record.slices.create(values, actor);
		return this.#answerWithSlice(context, { project: values.project, slice });
	}

	#get(context: SliceContext): Response {
		const named = this.#getNamed(context);
		const { slices, sliceStandings } = this.#record;
		const standing = sliceStandings.getOf(named);
		const names = sessionNamesOf(this.#record, named.project);
		const titles = groupTitlesOf(this.#record, named.project);
		return answer(context, {
			asOf: this.#record.log.now(),
			slice: {
				...withState(slices.get(named), standing),
				history: slices
					.getHistory(named)
					.map((event) => names.withActorName(titles.withTitlesIn(event))),
			},
			items: standing.workItems,
			epics: namedAmong(
				this.#record.epics.getAll(named.project),
				standing.workItems.map(({ epic }) => epic),
			),
			...repositoryWebOf(this.#record, named.project),
		});
	}

	async #edit(context: SliceContext): Promise<Response> {
		const { values, actor } = await readEdit(context, this.#record);
		const named = this.#getNamed(context);
		this.#record.slices.edit({ ...named, ...values }, actor);
		return this.#answerWithSlice(context, named);
	}

	async #setOrder(context: ProjectContext): Promise<Response> {
		const { session, slices } = await readBody(context, SliceOrder);
		recordSignOfLifeIfNamed(context, this.#record, session);
		const project = context.req.param("project");
		this.#record.slices.setOrder({ project, slices }, actorFor(session));
		return this.#getAll(context);
	}

	#getNamed(context: SliceContext): SliceNamed {
		const { project, number } = getNamedInAddress(this.#record.projects, {
			project: context.req.param("project"),
			number: context.req.param("slice"),
			kind: SLICE_KIND,
		});
		return { project, slice: number };
	}

	#answerWithSlice(context: ProjectContext, named: SliceNamed): Response {
		return answer(context, { slice: getWithState(this.#reading, named) });
	}
}
