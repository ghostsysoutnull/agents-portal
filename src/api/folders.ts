import { findRealFolder } from "../worktrees/real-folder.ts";

// Whether a folder is there, and its real path: what the addresses of the
// clone and of the worktrees ask outside the worktree script.
export type Folders = {
	// The folder with every symbolic link followed, or undefined when it is
	// not there or is not a folder.
	findReal(folder: string): Promise<string | undefined>;
};

// The real portal asks the disk.
export const DISK_FOLDERS: Folders = { findReal: findRealFolder };

// The sample portal says every folder is there, under the path it was named
// by, so that its answers are the same on every machine.
export const NAMED_FOLDERS: Folders = {
	findReal: async (folder) => folder,
};
