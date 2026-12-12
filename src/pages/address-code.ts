import type { AddressAnswer, NoLineAnswer } from "./addresses-answer.ts";
import { type Html, html } from "./html.ts";
import { PAGES_AND_API_ADDRESS } from "./project-paths.ts";

// An address as the page of pages and API reads it; a page's is read with GET.
export type ShownAddress = NoLineAnswer & Pick<AddressAnswer, "needsQuery">;

const PROJECT_PART = "{project}";

// A part to fill, such as {project} or {item}.
const PART = /(\{[^}]*\})/;

// An address on the page of pages and API, with its parts to fill set apart:
// a link to its answer for the chosen project when a click can open it,
// otherwise text.
export class AddressCode {
	readonly #project: string | undefined;

	// With no project chosen, an address with {project} is text.
	constructor(project: string | undefined) {
		this.#project = project;
	}

	render(address: ShownAddress): Html {
		const code = codeOf(address.address);
		const link = this.#findLinkOf(address);
		return link === undefined
			? html`<code class="address">${code}</code>`
			: html`<a class="address" href="${link}"><code>${code}</code></a>`;
	}

	// A click opens an address that reads, needs no query and no part but the
	// project. The page's own address is the page, and no link.
	#findLinkOf({
		method,
		address,
		needsQuery,
	}: ShownAddress): string | undefined {
		if (
			method !== "GET" ||
			needsQuery !== undefined ||
			address === PAGES_AND_API_ADDRESS
		) {
			return undefined;
		}
		return this.findOpenable(address);
	}

	// The address with the chosen project's key when nothing else is left to
	// fill, so that a click can open it.
	findOpenable(address: string): string | undefined {
		const filled = this.withProject(address);
		return PART.test(filled) ? undefined : filled;
	}

	// The address with the chosen project's key in place of {project}, and
	// every other part as it is written.
	withProject(address: string): string {
		return this.#project === undefined
			? address
			: address.replaceAll(PROJECT_PART, encodeURIComponent(this.#project));
	}
}

// The address as written, each part to fill in a span of its own.
function codeOf(address: string): Html {
	const pieces = address.split(PART);
	return html`${pieces.map((piece) =>
		PART.test(piece) ? html`<span class="part">${piece}</span>` : piece,
	)}`;
}
