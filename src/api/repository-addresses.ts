import type { Hono } from "hono";
import { z } from "zod";
import { branchKey } from "../record/branches.ts";
import { API_CALLER } from "./actors.ts";
import { answer } from "./came-back.ts";
import { commitAnswer } from "./commit-answer.ts";
import { commitId, instant, text } from "./fields.ts";
import { readBody } from "./input.ts";
import { takes } from "./named-input.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";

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

// A remote's page on GitHub: its owner and its repository, each a name GitHub
// can have, and nothing after them.
const GITHUB_REPOSITORY =
	/^https:\/\/github\.com\/([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+)$/;

const NAMES_GITHUB_HAS_NOT = [".", ".."];

const githubWeb = z
	.string()
	.refine(
		isGitHubRepository,
		"a remote's web is https://github.com/, its owner, / and its repository",
	)
	.meta({ examples: ["https://github.com/owner/repository"] });

function isGitHubRepository(web: string): boolean {
	const parts = GITHUB_REPOSITORY.exec(web)?.slice(1) ?? [];
	return (
		parts.length > 0 &&
		parts.every((part) => !NAMES_GITHUB_HAS_NOT.includes(part))
	);
}

const StateRemote = z.object({ name: text, web: githubWeb });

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
	remotes: z
		.array(StateRemote)
		.refine(
			(remotes) => isEachOnce(remotes.map((remote) => remote.name)),
			"a remote is in remotes once, by its name",
		)
		.optional(),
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
		api.post(repository, takes({ body: RepositoryStateBody }), (context) =>
			this.#takeState(context),
		);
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
		const commits = this.#record.commits.getAll(project).map(commitAnswer);
		return answer(context, { commits });
	}
}
