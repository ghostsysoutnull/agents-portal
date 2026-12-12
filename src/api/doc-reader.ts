import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { messageOf } from "../logging/logger.ts";

// The two words the portal fills in. Any other word in braces is the doc's own.
type Placeholder = "portal" | "folder";
const PLACEHOLDERS = /\{(portal|folder)\}/g;

export type DocReaderSetup = {
	// Such as http://127.0.0.1:4270.
	readonly portalAddress: string;
	// With no slash at its end.
	readonly portalFolder: string;
};

// What a doc that cannot be read is refused with: the file and the system's
// reason, such as ENOENT.
export type Unreadable = (file: string, reason: string) => Error;

// Reads a doc of the portal's own folder, filled in with where this portal is.
export class DocReader {
	readonly #folder: string;
	readonly #filling: Readonly<Record<Placeholder, string>>;

	constructor({ portalAddress, portalFolder }: DocReaderSetup) {
		this.#folder = portalFolder;
		this.#filling = { portal: portalAddress, folder: portalFolder };
	}

	// Read at each call, so that the doc is always the one of the code that
	// runs. The doc is given by its place in the portal's folder.
	async read(placeInFolder: string, unreadable: Unreadable): Promise<string> {
		const file = join(this.#folder, placeInFolder);
		return this.#fillIn(await readOrRefuse(file, unreadable));
	}

	// In one pass, and with a function, so that a folder whose name holds $&
	// or {portal} is put in as it is written.
	#fillIn(text: string): string {
		return text.replaceAll(
			PLACEHOLDERS,
			(_placeholder, word: Placeholder) => this.#filling[word],
		);
	}
}

async function readOrRefuse(
	file: string,
	unreadable: Unreadable,
): Promise<string> {
	try {
		return await readFile(file, "utf8");
	} catch (error) {
		throw unreadable(file, reasonOf(error));
	}
}

// The system's code for why a file was not read, such as ENOENT.
function reasonOf(error: unknown): string {
	return error instanceof Error && "code" in error
		? String(error.code)
		: messageOf(error);
}
