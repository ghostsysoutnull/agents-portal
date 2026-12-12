import type { Session } from "../record/sessions.ts";
import type { Folders } from "./folders.ts";
import { liveSessionsOf } from "./live-sessions.ts";
import type { PortalRecord } from "./portal-record.ts";
import { WorktreeAnswers } from "./worktree-answers.ts";

type SessionInFolder = Session & { readonly folder: string };

// The sessions of a project by the folder each works in, every folder with
// its symbolic links followed where it is there, and as given otherwise.
export class WorktreeSessions {
	readonly #record: PortalRecord;
	readonly #folders: Folders;

	constructor(record: PortalRecord, folders: Folders) {
		this.#record = record;
		this.#folders = folders;
	}

	// The answers of a project's worktrees, with its sessions as they are now.
	async answersFor(project: string): Promise<WorktreeAnswers> {
		return new WorktreeAnswers(
			await this.#byFolderOf(this.#record.sessions.getAll(project)),
			liveSessionsOf(this.#record, project),
		);
	}

	// Each folder the sessions gave is read once.
	async #byFolderOf(
		sessions: readonly Session[],
	): Promise<ReadonlyMap<string, readonly Session[]>> {
		const inFolders = sessions.filter(hasFolder);
		const given = new Set(inFolders.map(({ folder }) => folder));
		const realOf = new Map(
			await Promise.all(
				[...given].map(
					async (folder) => [folder, await this.#realOrGiven(folder)] as const,
				),
			),
		);
		return Map.groupBy(inFolders, ({ folder }) => realOf.get(folder) ?? folder);
	}

	async #realOrGiven(folder: string): Promise<string> {
		return (await this.#folders.findReal(folder)) ?? folder;
	}
}

function hasFolder(session: Session): session is SessionInFolder {
	return session.folder !== undefined;
}
