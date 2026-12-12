import type { Context, Hono } from "hono";
import { z } from "zod";
import { compareTimes } from "../record/is-before.ts";
import { API_CALLER, actorFor } from "./actors.ts";
import { answer } from "./came-back.ts";
import {
	folder,
	instant,
	projectKey,
	sessionNumber,
	text,
	workItemId,
} from "./fields.ts";
import { readBody, readQuery } from "./input.ts";
import { takes } from "./named-input.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import type { ProjectStanding } from "./project-standing.ts";
import { recordSignOfLifeIfNamed } from "./work-item-addresses.ts";

const NewProject = z.object({ key: projectKey, name: text });

const NewLead = z.object({
	agent: text,
	claudeCodeSessionId: text.optional(),
	folder: folder.optional(),
});

// That it names open work items of the project, each once, is the record's to
// judge, after the sign of life.
const OpenWorkOrder = z.object({
	items: z.array(workItemId),
	session: sessionNumber.optional(),
});

const EventsQuery = z.object({ from: instant.optional() });

// The addresses of a project as a whole: the project and where it stands, its
// briefing, the lead, the order of its open work, its handoffs and its log.
export class ProjectAddresses {
	readonly #record: PortalRecord;
	readonly #standing: ProjectStanding;

	constructor(record: PortalRecord, standing: ProjectStanding) {
		this.#record = record;
		this.#standing = standing;
	}

	addTo(api: Hono<PortalEnv>): void {
		api.get("/projects", (context) => this.#getAll(context));
		api.post("/projects", takes({ body: NewProject }), (context) =>
			this.#create(context),
		);
		api.get("/projects/:project", (context) => this.#get(context));
		api.get("/projects/:project/briefing", (context) =>
			this.#getBriefing(context),
		);
		api.post("/projects/:project/lead", takes({ body: NewLead }), (context) =>
			this.#lead(context),
		);
		api.post(
			"/projects/:project/order",
			takes({ body: OpenWorkOrder }),
			(context) => this.#setOrder(context),
		);
		api.get("/projects/:project/handoffs", (context) =>
			this.#getHandoffs(context),
		);
		api.get(
			"/projects/:project/events",
			takes({ query: EventsQuery }),
			(context) => this.#getEvents(context),
		);
	}

	#getAll(context: Context<PortalEnv>): Response {
		return answer(context, { projects: this.#record.projects.getAll() });
	}

	async #create(context: Context<PortalEnv>): Promise<Response> {
		const project = await readBody(context, NewProject);
		this.#record.projects.create(project, API_CALLER);
		return answer(context, { project: this.#record.projects.get(project.key) });
	}

	#get(context: ProjectContext): Response {
		const key = context.req.param("project");
		const project = this.#record.projects.get(key);
		return answer(context, { project, ...this.#standing.getOf(key) });
	}

	#getBriefing(context: ProjectContext): Response {
		const briefing = this.#getBriefingOf(context.req.param("project"));
		return answer(context, { briefing });
	}

	async #lead(context: ProjectContext): Promise<Response> {
		const project = context.req.param("project");
		const lead = await readBody(context, NewLead);
		const session = this.#record.sessions.open({ project, ...lead });
		const briefing = this.#getBriefingOf(project);
		return answer(context, { session, briefing });
	}

	// The retrospective and the suggestions still watched are added here, not
	// in the record's briefing, so that the pages that read the briefing's
	// parts do not pay for them.
	#getBriefingOf(project: string) {
		const { briefings, retrospectives } = this.#record;
		const retrospective = retrospectives.findForBriefing(project);
		const suggestionsWatched = retrospectives.getSuggestionsWatched(project);
		return {
			...briefings.get(project),
			...(retrospective === undefined ? {} : { retrospective }),
			...(suggestionsWatched.length === 0 ? {} : { suggestionsWatched }),
		};
	}

	async #setOrder(context: ProjectContext): Promise<Response> {
		const { items, session } = await readBody(context, OpenWorkOrder);
		recordSignOfLifeIfNamed(context, this.#record, session);
		const project = context.req.param("project");
		this.#record.workItems.setOrder({ project, items }, actorFor(session));
		return answer(context, {
			openItems: this.#standing.getOpenItemsOf(project),
		});
	}

	#getHandoffs(context: ProjectContext): Response {
		const handoffs = this.#record.handoffs.getAll(context.req.param("project"));
		return answer(context, { handoffs });
	}

	#getEvents(context: ProjectContext): Response {
		const project = this.#record.projects.get(context.req.param("project"));
		const { from } = readQuery(context, EventsQuery);
		const events = this.#record.log
			.getEvents(project.key)
			.filter(
				(event) => from === undefined || compareTimes(event.at, from) >= 0,
			);
		return answer(context, { events });
	}
}
