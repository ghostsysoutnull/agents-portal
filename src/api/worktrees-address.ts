import type { Hono } from "hono";
import type { Listing } from "../worktrees/worktree-script.ts";
import { answer } from "./came-back.ts";
import type { CloneReader } from "./clone-reader.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { shellQuoted } from "./shell-quoted.ts";
import type { WorktreeSessions } from "./worktree-sessions.ts";

export type WorktreesAddressSetup = {
	readonly record: PortalRecord;
	readonly cloneReader: CloneReader;
	readonly worktreeSessions: WorktreeSessions;
	// The whole path of the portal's own copy of the script, which makes a
	// clone known from any clone.
	readonly scriptFile: string;
};

// What the Worktrees page shows: the clone the portal knows, as its own copy
// of the script lists it, with the sessions that work in each worktree.
export class WorktreesAddress {
	readonly #record: PortalRecord;
	readonly #cloneReader: CloneReader;
	readonly #worktreeSessions: WorktreeSessions;
	readonly #command: string;

	constructor({
		record,
		cloneReader,
		worktreeSessions,
		scriptFile,
	}: WorktreesAddressSetup) {
		this.#record = record;
		this.#cloneReader = cloneReader;
		this.#worktreeSessions = worktreeSessions;
		this.#command = `python3 ${shellQuoted(scriptFile)} install`;
	}

	addTo(api: Hono<PortalEnv>): void {
		api.get("/projects/:project/worktrees", (context) => this.#get(context));
	}

	async #get(context: ProjectContext): Promise<Response> {
		const project = context.req.param("project");
		const reading = await this.#cloneReader.read(project);
		const read =
			"worktrees" in reading
				? await this.#listedAnswerOf(project, reading)
				: reading;
		return answer(context, {
			asOf: this.#record.log.now(),
			command: this.#command,
			...read,
		});
	}

	async #listedAnswerOf(project: string, listing: Listing): Promise<object> {
		const answers = await this.#worktreeSessions.answersFor(project);
		return {
			clone: listing.clone,
			worktrees: listing.worktrees.map((listed) => answers.answer(listed)),
		};
	}
}
