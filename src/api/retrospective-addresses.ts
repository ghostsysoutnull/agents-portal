import type { Hono } from "hono";
import { z } from "zod";
import { MOST_FINDINGS_AT_A_TIME } from "../record/fault-kinds-reading.ts";
import { answer, recordSignOfLife } from "./came-back.ts";
import { sessionNumber } from "./fields.ts";
import { readBody } from "./input.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";

// Whatever else a body or an entry holds is not read. Only the types are
// checked here, before the sign of life. What fits a kind is the record's to
// judge, after it.
const NewStart = z.object({ session: sessionNumber });

const NewKind = z.object({
	session: sessionNumber,
	name: z.string(),
	belongs: z.string(),
});

const NewSorting = z.object({
	session: sessionNumber,
	findings: z
		.array(
			z.object({
				item: z.string(),
				number: z.int().positive(),
				kind: z.int().positive(),
			}),
		)
		.min(1)
		.max(MOST_FINDINGS_AT_A_TIME),
});

// The addresses of a project's retrospectives, and of the kinds of fault they
// sort findings into.
export class RetrospectiveAddresses {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(api: Hono<PortalEnv>): void {
		const retrospectives = "/projects/:project/retrospectives";
		api.get(retrospectives, (context) => this.#getAll(context));
		api.post(retrospectives, (context) => this.#start(context));
		api.post(`${retrospectives}/kinds`, (context) => this.#makeKind(context));
		api.post(`${retrospectives}/sort`, (context) => this.#sort(context));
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

	// The findings under no kind are not answered: a kind is made many times
	// in one retrospective, and they would come back each time.
	async #makeKind(context: ProjectContext): Promise<Response> {
		const project = context.req.param("project");
		const newKind = await readBody(context, NewKind);
		recordSignOfLife(context, this.#record.signsOfLife, {
			project,
			session: newKind.session,
		});
		const { retrospectives } = this.#record;
		const kind = retrospectives.makeKind({ project, ...newKind });
		return answer(context, { kind, kinds: retrospectives.getKinds(project) });
	}

	// The next findings to sort come with the answer, so that no read is needed
	// between two sortings.
	async #sort(context: ProjectContext): Promise<Response> {
		const project = context.req.param("project");
		const sorting = await readBody(context, NewSorting);
		recordSignOfLife(context, this.#record.signsOfLife, {
			project,
			session: sorting.session,
		});
		const { retrospectives } = this.#record;
		const sorted = retrospectives.sort({ project, ...sorting });
		return answer(context, {
			...sorted,
			...retrospectives.getKindsAndUnsorted(project),
		});
	}

	#readingOf(project: string) {
		const { retrospectives } = this.#record;
		return {
			retrospectives: retrospectives.getAll(project),
			...retrospectives.getKindsAndUnsorted(project),
		};
	}
}
