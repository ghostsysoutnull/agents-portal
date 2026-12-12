import { DocReader, type DocReaderSetup } from "./doc-reader.ts";
import { HelpPageUnreadableError } from "./help-page-unreadable-error.ts";

// A help page as the list has it.
export type HelpPageEntry = {
	readonly name: string;
	readonly title: string;
};

// A help page with its text, as its doc has it, filled in.
export type HelpPageText = HelpPageEntry & { readonly text: string };

// The help pages that are written, in their order: the one place the list is.
// The doc of each is docs/help/{name}.md, and its first line is `# ` and the
// title written here.
export const HELP_PAGES: readonly [HelpPageEntry, ...HelpPageEntry[]] = [
	{ name: "new-project", title: "A new project on the portal" },
];

const DOCS_FOLDER = "docs/help";

// The help pages, each read from its doc in the portal's own folder.
export class HelpPages {
	readonly #reader: DocReader;

	constructor(setup: DocReaderSetup) {
		this.#reader = new DocReader(setup);
	}

	list(): readonly HelpPageEntry[] {
		return HELP_PAGES;
	}

	first(): HelpPageEntry {
		return HELP_PAGES[0];
	}

	// Only a name of the list leads to a file: what the caller wrote is never
	// made into a path.
	findEntry(name: string): HelpPageEntry | undefined {
		return HELP_PAGES.find((entry) => entry.name === name);
	}

	async read(entry: HelpPageEntry): Promise<HelpPageText> {
		const text = await this.#reader.read(
			`${DOCS_FOLDER}/${entry.name}.md`,
			(file, reason) => new HelpPageUnreadableError(file, reason),
		);
		return { ...entry, text };
	}
}
