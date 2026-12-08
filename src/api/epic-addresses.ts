import type { Context, Hono } from "hono";
import { EPIC_KIND, type EpicNamed } from "../record/epics.ts";
import { answer } from "./came-back.ts";
import { groupTitlesOf } from "./group-titles-of.ts";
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

type EpicContext = Context<PortalEnv, "/projects/:project/epics/:epic">;

// The addresses of a project's epics.
export class EpicAddresses {
	readonly #record: PortalRecord;
	readonly #reading: TitledReading<EpicNamed>;

	constructor(record: PortalRecord) {
		this.#record = record;
		this.#reading = { things: record.epics, standings: record.epicStandings };
	}

	addTo(api: Hono<PortalEnv>): void {
		const epics = "/projects/:project/epics";
		api.get(epics, (context) => this.#getAll(context));
		api.post(epics, (context) => this.#create(context));
		api.get(`${epics}/:epic`, (context) => this.#get(context));
		api.post(`${epics}/:epic/edit`, (context) => this.#edit(context));
	}

	#getAll(context: ProjectContext): Response {
		const project = context.req.param("project");
		const epics = getAllWithState(this.#record.epicStandings, project);
		return answer(context, { epics });
	}

	async #create(context: ProjectContext): Promise<Response> {
		const { values, actor } = await readCreation(context, this.#record);
		const epic = this.#record.epics.create(values, actor);
		return this.#answerWithEpic(context, { project: values.project, epic });
	}

	#get(context: EpicContext): Response {
		const named = this.#getNamed(context);
		const { epics, epicStandings } = this.#record;
		const standing = epicStandings.getOf(named);
		const names = sessionNamesOf(this.#record, named.project);
		const titles = groupTitlesOf(this.#record, named.project);
		return answer(context, {
			asOf: this.#record.log.now(),
			epic: {
				...withState(epics.get(named), standing),
				history: epics
					.getHistory(named)
					.map((event) => names.withActorName(titles.withTitlesIn(event))),
			},
			items: standing.workItems,
			slices: namedAmong(
				this.#record.slices.getAll(named.project),
				standing.workItems.map(({ slice }) => slice),
			),
			...repositoryWebOf(this.#record, named.project),
		});
	}

	async #edit(context: EpicContext): Promise<Response> {
		const { values, actor } = await readEdit(context, this.#record);
		const named = this.#getNamed(context);
		this.#record.epics.edit({ ...named, ...values }, actor);
		return this.#answerWithEpic(context, named);
	}

	#getNamed(context: EpicContext): EpicNamed {
		const { project, number } = getNamedInAddress(this.#record.projects, {
			project: context.req.param("project"),
			number: context.req.param("epic"),
			kind: EPIC_KIND,
		});
		return { project, epic: number };
	}

	#answerWithEpic(context: ProjectContext, named: EpicNamed): Response {
		return answer(context, { epic: getWithState(this.#reading, named) });
	}
}
