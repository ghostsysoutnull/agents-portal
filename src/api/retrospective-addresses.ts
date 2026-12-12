import type { Context, Hono } from "hono";
import { z } from "zod";
import { SET_SUGGESTION_STATES } from "../record/event.ts";
import { MOST_FINDINGS_AT_A_TIME } from "../record/fault-kinds-reading.ts";
import type { Retrospective } from "../record/retrospectives.ts";
import { UnknownRetrospectiveError } from "../record/unknown-retrospective-error.ts";
import { UnknownSuggestionError } from "../record/unknown-suggestion-error.ts";
import { answer, recordSignOfLife } from "./came-back.ts";
import {
	COMMIT_ID_EXAMPLE,
	commitId,
	sessionNumber,
	WHOLE_NUMBER_FROM_ONE,
} from "./fields.ts";
import { groupTitlesOf } from "./group-titles-of.ts";
import { readBody } from "./input.ts";
import { takes } from "./named-input.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { type SessionNames, sessionNamesOf } from "./session-names.ts";

type SuggestionContext = Context<
	PortalEnv,
	"/projects/:project/retrospectives/suggestions/:suggestion/state"
>;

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

const NewSuggestion = z.object({
	session: sessionNumber,
	text: z.string(),
	kind: z.int().positive(),
});

// In effect takes the commit, helped and withdrawn take why. When two rules
// are broken, the first is named. A made sample names both, so the example
// names the commit alone.
const NewSuggestionState = z
	.object({
		session: sessionNumber,
		state: z.enum(SET_SUGGESTION_STATES),
		commit: commitId.optional(),
		why: z.string().optional(),
	})
	.refine(
		({ state, commit }) => state !== "in-effect" || commit !== undefined,
		{
			message: "in-effect takes the commit that put it into effect",
			path: ["commit"],
		},
	)
	.refine(
		({ state, commit }) => state === "in-effect" || commit === undefined,
		{
			message: "only in-effect takes a commit",
			path: ["commit"],
		},
	)
	.refine(({ state, why }) => state === "in-effect" || why !== undefined, {
		message: "helped and withdrawn take why",
		path: ["why"],
	})
	.refine(({ state, why }) => state !== "in-effect" || why === undefined, {
		message: "in-effect takes no why",
		path: ["why"],
	})
	.meta({
		examples: [{ session: 1, state: "in-effect", commit: COMMIT_ID_EXAMPLE }],
	});

type RetrospectiveContext = Context<
	PortalEnv,
	"/projects/:project/retrospectives/:retrospective"
>;

// The addresses of a project's retrospectives, of the kinds of fault they
// sort findings into, and of their suggestions.
export class RetrospectiveAddresses {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(api: Hono<PortalEnv>): void {
		const retrospectives = "/projects/:project/retrospectives";
		api.get(retrospectives, (context) => this.#getAll(context));
		// Before the address of one retrospective, which would take "since-last"
		// or "periods" for its number.
		api.get(`${retrospectives}/since-last`, (context) =>
			this.#getSinceLast(context),
		);
		api.get(`${retrospectives}/periods`, (context) =>
			this.#getPeriods(context),
		);
		api.get(`${retrospectives}/:retrospective`, (context) =>
			this.#getOne(context),
		);
		api.post(retrospectives, takes({ body: NewStart }), (context) =>
			this.#start(context),
		);
		api.post(`${retrospectives}/kinds`, takes({ body: NewKind }), (context) =>
			this.#makeKind(context),
		);
		api.post(`${retrospectives}/sort`, takes({ body: NewSorting }), (context) =>
			this.#sort(context),
		);
		api.post(
			`${retrospectives}/suggestions`,
			takes({ body: NewSuggestion }),
			(context) => this.#suggest(context),
		);
		api.post(
			`${retrospectives}/suggestions/:suggestion/state`,
			takes({ body: NewSuggestionState }),
			(context) => this.#setState(context),
		);
	}

	#getAll(context: ProjectContext): Response {
		const project = context.req.param("project");
		const due = this.#record.retrospectives.findDue(project);
		const reading = this.#readingOf(project);
		const names = sessionNamesOf(this.#record, project);
		return answer(context, {
			...reading,
			retrospectives: reading.retrospectives.map((retrospective) =>
				withNames(retrospective, names),
			),
			...(due === undefined ? {} : { due }),
		});
	}

	// Apart from the reading, so that the Quality page, which reads the
	// retrospectives, does not pay for it.
	#getSinceLast(context: ProjectContext): Response {
		const project = context.req.param("project");
		return answer(context, this.#record.workSinceLast.getOf(project));
	}

	// Apart from the reading, as since-last is: the briefing reads the reading,
	// and should not pay for usage.
	#getPeriods(context: ProjectContext): Response {
		const project = context.req.param("project");
		const periods = this.#record.retrospectivePeriods.getOf(project);
		return answer(context, { periods });
	}

	#getOne(context: RetrospectiveContext): Response {
		const project = context.req.param("project");
		const { log, projects, retrospectiveDetails } = this.#record;
		projects.get(project);
		const detail = retrospectiveDetails.getOf(
			project,
			retrospectiveNumberIn(context),
		);
		const names = sessionNamesOf(this.#record, project);
		const titles = groupTitlesOf(this.#record, project);
		return answer(context, {
			asOf: log.now(),
			...detail,
			retrospective: withNames(detail.retrospective, names),
			history: detail.history.map((entry) =>
				"actor" in entry
					? names.withActorName(titles.withTitlesIn(entry))
					: names.withSessionName(entry),
			),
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

	async #suggest(context: ProjectContext): Promise<Response> {
		const project = context.req.param("project");
		const newSuggestion = await readBody(context, NewSuggestion);
		recordSignOfLife(context, this.#record.signsOfLife, {
			project,
			session: newSuggestion.session,
		});
		const { number } = this.#record.retrospectives.suggest({
			project,
			...newSuggestion,
		});
		return answer(context, this.#suggestionsWith(project, number));
	}

	// The suggestion in the address is judged after the sign of life and
	// before the record is called.
	async #setState(context: SuggestionContext): Promise<Response> {
		const project = context.req.param("project");
		const newState = await readBody(context, NewSuggestionState);
		recordSignOfLife(context, this.#record.signsOfLife, {
			project,
			session: newState.session,
		});
		const { number } = this.#record.retrospectives.setState({
			project,
			suggestion: suggestionNumberIn(context),
			...newState,
		});
		return answer(context, this.#suggestionsWith(project, number));
	}

	// The suggestion as the reading has it, and every suggestion of the
	// project.
	#suggestionsWith(project: string, number: number): object {
		const suggestions = this.#record.retrospectives.getSuggestions(project);
		const suggestion = suggestions.find((each) => each.number === number);
		return { suggestion, suggestions };
	}

	#readingOf(project: string) {
		const { retrospectives } = this.#record;
		return {
			retrospectives: retrospectives.getAll(project),
			...retrospectives.getKindsSuggestionsAndUnsorted(project),
		};
	}
}

// The session that started it and the one that holds it, each with its name.
function withNames(retrospective: Retrospective, names: SessionNames) {
	return names.withHeldByName(names.withSessionName(retrospective));
}

// A number that is not a whole number from 1 names no suggestion, as one the
// project does not have, and is quoted as given.
function suggestionNumberIn(context: SuggestionContext): number {
	const number = context.req.param("suggestion");
	if (!WHOLE_NUMBER_FROM_ONE.test(number)) {
		throw new UnknownSuggestionError(context.req.param("project"), number);
	}
	return Number(number);
}

// A number that is not a whole number from 1 names no retrospective, as one
// the project does not have, and is quoted as given.
function retrospectiveNumberIn(context: RetrospectiveContext): number {
	const number = context.req.param("retrospective");
	if (!WHOLE_NUMBER_FROM_ONE.test(number)) {
		throw new UnknownRetrospectiveError(context.req.param("project"), number);
	}
	return Number(number);
}
