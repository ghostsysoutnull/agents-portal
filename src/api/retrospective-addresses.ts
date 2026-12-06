import type { Hono } from "hono";
import { z } from "zod";
import { answer, recordSignOfLife } from "./came-back.ts";
import { sessionNumber } from "./fields.ts";
import { readBody } from "./input.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";

// Whatever else the body holds is not read.
const NewStart = z.object({ session: sessionNumber });

// The addresses of a project's retrospectives.
export class RetrospectiveAddresses {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(api: Hono<PortalEnv>): void {
		const retrospectives = "/projects/:project/retrospectives";
		api.get(retrospectives, (context) => this.#getAll(context));
		api.post(retrospectives, (context) => this.#start(context));
	}

	#getAll(context: ProjectContext): Response {
		const project = context.req.param("project");
		const due = this.#record.retrospectives.findDue(project);
		return answer(context, {
			...this.#readingOf(project),
			...(due === undefined ? {} : { due }),
		});
	}

	async #start(context: ProjectContext): Promise<Response> {
		const project = context.req.param("project");
		const { session } = await readBody(context, NewStart);
		recordSignOfLife(context, this.#record.signsOfLife, { project, session });
		const start = this.#record.retrospectives.start({ project, session });
		return answer(context, { ...start, ...this.#readingOf(project) });
	}

	#readingOf(project: string) {
		return { retrospectives: this.#record.retrospectives.getAll(project) };
	}
}
