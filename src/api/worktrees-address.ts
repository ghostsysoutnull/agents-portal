import type { Hono } from "hono";
import { findRealFolder } from "../worktrees/real-folder.ts";
import type {
	ListedClone,
	Listing,
	WorktreeScript,
} from "../worktrees/worktree-script.ts";
import { WorktreeScriptFailedError } from "../worktrees/worktree-script-failed-error.ts";
import { WorktreeScriptRefusedError } from "../worktrees/worktree-script-refused-error.ts";
import { WorktreesNotReadInTimeError } from "../worktrees/worktrees-not-read-in-time-error.ts";
import { answer } from "./came-back.ts";
import { liveSessionsOf } from "./live-sessions.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { shellQuoted } from "./shell-quoted.ts";
import {
	sessionsByFolderOf,
	type WorktreeAnswer,
	WorktreeAnswers,
} from "./worktree-answers.ts";

export type WorktreesAddressSetup = {
	readonly record: PortalRecord;
	readonly worktreeScript: WorktreeScript;
	// The whole path of the portal's own copy of the script, which makes a
	// clone known from any clone.
	readonly scriptFile: string;
};

// What the portal knows of a project's clone, as the address answers it: none,
// a clone whose folder is gone, one whose worktrees could not be read, or one
// listed with its worktrees.
type CloneReading =
	| { readonly clone: null }
	| { readonly clone: { readonly folder: string; readonly gone: true } }
	| { readonly clone: { readonly folder: string; readonly failure: string } }
	| {
			readonly clone: ListedClone;
			readonly worktrees: readonly WorktreeAnswer[];
	  };

// The clone the portal knows for a project: its folder as it was made known,
// and with every symbolic link followed.
type ClonePlace = {
	readonly project: string;
	readonly folder: string;
	readonly realFolder: string;
};

// What the Worktrees page shows: the clone the portal knows, as its own copy
// of the script lists it, with the sessions that work in each worktree.
export class WorktreesAddress {
	readonly #record: PortalRecord;
	readonly #worktreeScript: WorktreeScript;
	readonly #command: string;

	constructor({ record, worktreeScript, scriptFile }: WorktreesAddressSetup) {
		this.#record = record;
		this.#worktreeScript = worktreeScript;
		this.#command = `python3 ${shellQuoted(scriptFile)} install`;
	}

	addTo(api: Hono<PortalEnv>): void {
		api.get("/projects/:project/worktrees", (context) => this.#get(context));
	}

	// An unknown project is refused before the script runs.
	async #get(context: ProjectContext): Promise<Response> {
		const project = context.req.param("project");
		const clone = this.#record.clones.get(project);
		const reading =
			clone === undefined
				? { clone: null }
				: await this.#readClone(project, clone.folder);
		return answer(context, {
			asOf: this.#record.log.now(),
			command: this.#command,
			...reading,
		});
	}

	async #readClone(project: string, folder: string): Promise<CloneReading> {
		const realFolder = await findRealFolder(folder);
		if (realFolder === undefined) {
			return { clone: { folder, gone: true } };
		}
		return this.#readThere({ project, folder, realFolder });
	}

	// A list that fails in any way is answered with its line.
	async #readThere(place: ClonePlace): Promise<CloneReading> {
		try {
			return await this.#readListing(place);
		} catch (error) {
			if (isFailedList(error)) {
				return { clone: { folder: place.folder, failure: error.message } };
			}
			throw error;
		}
	}

	async #readListing({
		project,
		folder,
		realFolder,
	}: ClonePlace): Promise<CloneReading> {
		const listing = await this.#worktreeScript.list(folder);
		if (listing.clone.folder !== realFolder) {
			const failure = `${folder} is no longer the main folder of its clone: run install in its main folder.`;
			return { clone: { folder, failure } };
		}
		const worktrees = await this.#answersOf(project, listing);
		return { clone: listing.clone, worktrees };
	}

	async #answersOf(
		project: string,
		listing: Listing,
	): Promise<readonly WorktreeAnswer[]> {
		const sessions = this.#record.sessions.getAll(project);
		const answers = new WorktreeAnswers(
			await sessionsByFolderOf(sessions),
			liveSessionsOf(this.#record, project),
		);
		return listing.worktrees.map((listed) => answers.answer(listed));
	}
}

function isFailedList(error: unknown): error is Error {
	return (
		error instanceof WorktreeScriptRefusedError ||
		error instanceof WorktreeScriptFailedError ||
		error instanceof WorktreesNotReadInTimeError
	);
}
