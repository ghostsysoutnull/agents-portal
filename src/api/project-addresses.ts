import type { Context, Hono } from "hono";
import { z } from "zod";
import type { WorkItem } from "../record/work-items.ts";
import { API_CALLER } from "./actors.ts";
import { answer } from "./came-back.ts";
import { instant, projectKey, text, WORK_ITEM_STATUSES } from "./fields.ts";
import { readBody, readQuery } from "./input.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";

const NewProject = z.object({ key: projectKey, name: text });

const NewLead = z.object({
	agent: text,
	claudeCodeSessionId: text.optional(),
});

const EventsQuery = z.object({ from: instant.optional() });

// The addresses of a project as a whole: the project, its briefing, the lead,
// its handoffs and its log.
export class ProjectAddresses {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(api: Hono<PortalEnv>): void {
		api.get("/projects", (context) => this.#getAll(context));
		api.post("/projects", (context) => this.#create(context));
		api.get("/projects/:project", (context) => this.#get(context));
		api.get("/projects/:project/briefing", (context) =>
			this.#getBriefing(context),
		);
		api.post("/projects/:project/lead", (context) => this.#lead(context));
		api.get("/projects/:project/handoffs", (context) =>
			this.#getHandoffs(context),
		);
		api.get("/projects/:project/events", (context) => this.#getEvents(context));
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
		const counts = countByStatus(this.#record.workItems.getAll(key));
		return answer(context, { project, counts });
	}

	#getBriefing(context: ProjectContext): Response {
		const briefing = this.#record.briefings.get(context.req.param("project"));
		return answer(context, { briefing });
	}

	async #lead(context: ProjectContext): Promise<Response> {
		const project = context.req.param("project");
		const lead = await readBody(context, NewLead);
		const session = this.#record.sessions.open({ project, ...lead });
		const briefing = this.#record.briefings.get(project);
		return answer(context, { session, briefing });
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
				(event) =>
					from === undefined || Temporal.Instant.compare(event.at, from) >= 0,
			);
		return answer(context, { events });
	}
}

function countByStatus(workItems: readonly WorkItem[]): object {
	return Object.fromEntries(
		WORK_ITEM_STATUSES.map((status) => [
			status,
			workItems.filter((workItem) => workItem.status === status).length,
		]),
	);
}
