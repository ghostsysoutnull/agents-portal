import type { Hono } from "hono";
import { z } from "zod";
import type {
	ListedClone,
	WorktreeScript,
} from "../worktrees/worktree-script.ts";
import { actorFor } from "./actors.ts";
import { answer } from "./came-back.ts";
import { folder, sessionNumber } from "./fields.ts";
import { FolderNotThereError } from "./folder-not-there-error.ts";
import type { Folders } from "./folders.ts";
import { readBody } from "./input.ts";
import { takes } from "./named-input.ts";
import { NotMainFolderError } from "./not-main-folder-error.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { recordSignOfLifeIfNamed } from "./work-item-addresses.ts";

const CloneBody = z.object({ folder, session: sessionNumber.optional() });

export type CloneAddressSetup = {
	readonly record: PortalRecord;
	readonly worktreeScript: WorktreeScript;
	readonly folders: Folders;
};

// Makes a project's clone known by its main folder, once the portal's own
// copy of the worktree script has listed the clone there.
export class CloneAddress {
	readonly #record: PortalRecord;
	readonly #worktreeScript: WorktreeScript;
	readonly #folders: Folders;

	constructor({ record, worktreeScript, folders }: CloneAddressSetup) {
		this.#record = record;
		this.#worktreeScript = worktreeScript;
		this.#folders = folders;
	}

	addTo(api: Hono<PortalEnv>): void {
		api.post(
			"/projects/:project/clone",
			takes({ body: CloneBody }),
			(context) => this.#locate(context),
		);
	}

	// The project and the session are checked before the script runs, and
	// whether the folder is new is judged once it has ended. The folder is
	// kept as list names it, so that a / at its end or a link to it makes no
	// clone of its own.
	async #locate(context: ProjectContext): Promise<Response> {
		const project = context.req.param("project");
		const { folder, session } = await readBody(context, CloneBody);
		this.#record.projects.get(project);
		recordSignOfLifeIfNamed(context, this.#record, session);
		const clone = await this.#readCloneAt(folder);
		this.#record.clones.locate(project, clone.folder, actorFor(session));
		return answer(context, {
			clone: { folder: clone.folder, mainBranch: clone.mainBranch },
		});
	}

	// The folder is the main folder when it is the one list names, each with
	// every symbolic link followed.
	async #readCloneAt(folder: string): Promise<ListedClone> {
		const realFolder = await this.#folders.findReal(folder);
		if (realFolder === undefined) {
			throw new FolderNotThereError(folder);
		}
		const { clone } = await this.#worktreeScript.list(folder);
		if (clone.folder !== realFolder) {
			throw new NotMainFolderError(folder, clone.folder);
		}
		return clone;
	}
}
