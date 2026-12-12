import { type Html, html } from "./html.ts";
import { helpPagePath } from "./project-paths.ts";

// Code is found first, in the whole text; nothing inside it is read.
const CODE = /`([^`]+)`/g;

// In the text between code, a link or a mark, found left to right.
const LINK_OR_MARK =
	/\[(?<words>[^\]]*)\]\((?<address>[^)]*)\)|\[(?<mark>asked|refused)\]/g;

const WEB_ADDRESS = /^https?:\/\//;
const HELP_FILE = /^([^/]+)\.md$/;

type Found = Partial<Record<"words" | "address" | "mark", string>>;

// A help doc's words as HTML: code, links and marks are read, and every other
// character is shown as text, so no HTML of the doc reaches the page.
export class HelpInline {
	readonly #pageNames: ReadonlySet<string>;

	// The names of the help pages of the list: the files that a link may name.
	constructor(pageNames: ReadonlySet<string>) {
		this.#pageNames = pageNames;
	}

	render(text: string): Html {
		const pieces = text
			.split(CODE)
			.map((part, index) =>
				index % 2 === 1
					? html`<code>${part}</code>`
					: this.#renderOutsideCode(part),
			);
		return html`${pieces}`;
	}

	#renderOutsideCode(text: string): Html {
		const pieces: Html[] = [];
		let readUpTo = 0;
		for (const found of text.matchAll(LINK_OR_MARK)) {
			pieces.push(html`${text.slice(readUpTo, found.index)}`);
			pieces.push(this.#renderFound(found.groups ?? {}));
			readUpTo = found.index + found[0].length;
		}
		pieces.push(html`${text.slice(readUpTo)}`);
		return html`${pieces}`;
	}

	#renderFound({ words, address, mark }: Found): Html {
		if (mark !== undefined) {
			return html`<span class="mark ${mark}">${mark}</span>`;
		}
		const link = this.#linkAddress(address ?? "");
		return link === undefined
			? html`${words ?? ""}`
			: html`<a href="${link}">${words ?? ""}</a>`;
	}

	// The file of a help page of the list leads to that page, and a web
	// address to itself; any other address is no link.
	#linkAddress(address: string): string | undefined {
		if (WEB_ADDRESS.test(address)) {
			return address;
		}
		const name = HELP_FILE.exec(address)?.[1];
		return name !== undefined && this.#pageNames.has(name)
			? helpPagePath(name)
			: undefined;
	}
}
