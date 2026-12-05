import type { Hono } from "hono";
import { z } from "zod";
import { branchKey } from "../record/branches.ts";
import type { Commit } from "../record/repository.ts";
import { API_CALLER } from "./actors.ts";
import { answer } from "./came-back.ts";
import { instant, text } from "./fields.ts";
import { readBody } from "./input.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";

const commitId = z
	.string()
	.regex(
		/^[0-9a-f]{40}$/,
		"a commit's id is 40 characters, each a digit or a letter from a to f",
	);

const StateCommit = z.object({
	id: commitId,
	parents: z.array(commitId),
	message: z.string(),
	author: text,
	at: instant,
});

const StateBranch = z.object({
	name: text,
	remote: text.optional(),
	tip: commitId,
});

// Whatever else the body holds is not read, a session included: a state is no
// sign of life of any session.
const RepositoryStateBody = z.object({
	commits: z
		.array(StateCommit)
		.refine(
			(commits) => isEachOnce(commits.map((commit) => commit.id)),
			"a commit is in commits once",
		),
	branches: z
		.array(StateBranch)
		.refine(
			(branches) => isEachOnce(branches.map(branchKey)),
			"a branch is in branches once, by its name and its remote",
		),
});

function isEachOnce(keys: readonly string[]): boolean {
	return new Set(keys).size === keys.length;
}

// The addresses of a project's repository: the states the script sends, where
// the branches stand, and the commits.
export class RepositoryAddresses {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(api: Hono<PortalEnv>): void {
		const repository = "/projects/:project/repository";
		api.get(repository, (context) => this.#getRepository(context));
		api.post(repository, (context) => this.#takeState(context));
		api.get("/projects/:project/commits", (context) =>
			this.#getCommits(context),
		);
	}

	#getRepository(context: ProjectContext): Response {
		const project = context.req.param("project");
		return answer(context, this.#record.commits.getRepository(project));
	}

	async #takeState(context: ProjectContext): Promise<Response> {
		const state = await readBody(context, RepositoryStateBody);
		const project = context.req.param("project");
		this.#record.commits.takeState({ project, ...state }, API_CALLER);
		return this.#getRepository(context);
	}

	#getCommits(context: ProjectContext): Response {
		const project = context.req.param("project");
		const commits = this.#record.commits.getAll(project).map(withoutNames);
		return answer(context, { commits });
	}
}

// A commit's work items are answered from AP-64 on.
function withoutNames({ names: _names, ...commit }: Commit): object {
	return commit;
}
