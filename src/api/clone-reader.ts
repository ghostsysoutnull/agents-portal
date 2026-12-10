import { findRealFolder } from "../worktrees/real-folder.ts";
import type { Listing, WorktreeScript } from "../worktrees/worktree-script.ts";
import { WorktreeScriptFailedError } from "../worktrees/worktree-script-failed-error.ts";
import { WorktreeScriptRefusedError } from "../worktrees/worktree-script-refused-error.ts";
import { WorktreesNotReadInTimeError } from "../worktrees/worktrees-not-read-in-time-error.ts";
import type { PortalRecord } from "./portal-record.ts";

// What the portal knows of a project's clone: none, a clone whose folder is
// gone, one whose worktrees could not be read, or one listed with its
// worktrees.
export type CloneReading =
	| { readonly clone: null }
	| { readonly clone: { readonly folder: string; readonly gone: true } }
	| { readonly clone: { readonly folder: string; readonly failure: string } }
	| Listing;

// Reads the clone the portal knows for a project with its own copy of the
// script's list, in the folder that was made known.
export class CloneReader {
	readonly #record: PortalRecord;
	readonly #worktreeScript: WorktreeScript;

	constructor(record: PortalRecord, worktreeScript: WorktreeScript) {
		this.#record = record;
		this.#worktreeScript = worktreeScript;
	}

	// An unknown project is refused before the script runs.
	async read(project: string): Promise<CloneReading> {
		const clone = this.#record.clones.get(project);
		if (clone === undefined) {
			return { clone: null };
		}
		const realFolder = await findRealFolder(clone.folder);
		if (realFolder === undefined) {
			return { clone: { folder: clone.folder, gone: true } };
		}
		return this.#readThere(clone.folder, realFolder);
	}

	// A list that fails in any way is answered with its line.
	async #readThere(folder: string, realFolder: string): Promise<CloneReading> {
		try {
			return await this.#readListing(folder, realFolder);
		} catch (error) {
			if (isFailedList(error)) {
				return { clone: { folder, failure: error.message } };
			}
			throw error;
		}
	}

	// The folder is still the main folder when it is the one list names, each
	// with every symbolic link followed: another clone may stand there now.
	async #readListing(
		folder: string,
		realFolder: string,
	): Promise<CloneReading> {
		const listing = await this.#worktreeScript.list(folder);
		if (listing.clone.folder !== realFolder) {
			const failure = `${folder} is no longer the main folder of its clone: run install in its main folder.`;
			return { clone: { folder, failure } };
		}
		return listing;
	}
}

function isFailedList(error: unknown): error is Error {
	return (
		error instanceof WorktreeScriptRefusedError ||
		error instanceof WorktreeScriptFailedError ||
		error instanceof WorktreesNotReadInTimeError
	);
}
