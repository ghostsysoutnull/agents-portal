import { DocReader, type DocReaderSetup } from "./doc-reader.ts";
import { SetupGuideUnreadableError } from "./setup-guide-unreadable-error.ts";

// Where the guide sits in the portal's folder.
const GUIDE_IN_FOLDER = "docs/setup/setup-guide.md";

export type SetupGuideSetup = DocReaderSetup;

// The guide an agent follows to put a repository on the portal, read from the
// portal's own folder and filled in with where this portal is.
export class SetupGuide {
	readonly #reader: DocReader;

	constructor(setup: SetupGuideSetup) {
		this.#reader = new DocReader(setup);
	}

	async read(): Promise<string> {
		return this.#reader.read(
			GUIDE_IN_FOLDER,
			(file, reason) => new SetupGuideUnreadableError(file, reason),
		);
	}
}
