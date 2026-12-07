import {
	mkdirSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";

const OWNER_ONLY = 0o600;

// The path of a file beside the record's file, named after it: the record
// file's name with what follows its last dot replaced by the ending, or with
// the ending added when it has no dot.
export function pathBesideRecord(databaseFile: string, ending: string): string {
	const name = basename(databaseFile);
	const lastDot = name.lastIndexOf(".");
	const stem = lastDot === -1 ? name : name.slice(0, lastDot);
	return join(dirname(databaseFile), `${stem}${ending}`);
}

// The file's text read as JSON, undefined when it is not there or cannot be
// read as JSON.
export function findJsonAt(path: string): unknown {
	try {
		return JSON.parse(readFileSync(path, "utf8"));
	} catch {
		return undefined;
	}
}

// Written beside the path first, with ".new" added, and then renamed, so that
// no half-written file is read. The file is made owner-only before the text
// goes into it. Throws what failed, and leaves what was at the path as it
// was, with no .new file.
export function writeThroughNewFile(path: string, text: string): void {
	try {
		writeAndRename(path, text);
	} catch (error) {
		removeQuietly(newPathOf(path));
		throw error;
	}
}

function writeAndRename(path: string, text: string): void {
	const newPath = newPathOf(path);
	mkdirSync(dirname(path), { recursive: true });
	rmSync(newPath, { force: true });
	writeFileSync(newPath, text, { flag: "wx", mode: OWNER_ONLY });
	renameSync(newPath, path);
}

function newPathOf(path: string): string {
	return `${path}.new`;
}

// Its folder may be missing or unusable too: the write has failed already,
// and that failure is the one to report.
function removeQuietly(path: string): void {
	try {
		rmSync(path, { force: true });
	} catch {
		return;
	}
}
