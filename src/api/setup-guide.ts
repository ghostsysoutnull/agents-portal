import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { messageOf } from "../logging/logger.ts";
import { SetupGuideUnreadableError } from "./setup-guide-unreadable-error.ts";

// Where the guide sits in the portal's folder.
const GUIDE_IN_FOLDER = "docs/setup/setup-guide.md";

// The two words the portal fills in. Any other word in braces is the agent's.
type Placeholder = "portal" | "folder";
const PLACEHOLDERS = /\{(portal|folder)\}/g;

export type SetupGuideSetup = {
	// Such as http://127.0.0.1:4270.
	readonly portalAddress: string;
	// With no slash at its end.
	readonly portalFolder: string;
};

// The guide an agent follows to put a repository on the portal, read from the
// portal's own folder and filled in with where this portal is.
export class SetupGuide {
	readonly #file: string;
	readonly #filling: Readonly<Record<Placeholder, string>>;

	constructor({ portalAddress, portalFolder }: SetupGuideSetup) {
		this.#file = join(portalFolder, GUIDE_IN_FOLDER);
		this.#filling = { portal: portalAddress, folder: portalFolder };
	}

	// Read at each call, so that the guide is always the one of the code that
	// runs.
	async read(): Promise<string> {
		return this.#fillIn(await this.#readFile());
	}

	async #readFile(): Promise<string> {
		try {
			return await readFile(this.#file, "utf8");
		} catch (error) {
			throw new SetupGuideUnreadableError(this.#file, reasonOf(error));
		}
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

// The system's code for why a file was not read, such as ENOENT.
function reasonOf(error: unknown): string {
	return error instanceof Error && "code" in error
		? String(error.code)
		: messageOf(error);
}
