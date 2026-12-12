import { AddressCode, type ShownAddress } from "./address-code.ts";
import type {
	AddressAnswer,
	AddressesAnswer,
	AddressMethod,
	GroupAnswer,
	PageAddressAnswer,
} from "./addresses-answer.ts";
import { copyMark } from "./copy-buttons.ts";
import { copyScript } from "./copy-script.ts";
import { countedHeading } from "./counted-heading.ts";
import { type Html, html } from "./html.ts";
import { framedPage } from "./page-frame.ts";
import {
	apiCountOf,
	PAGES_AND_API,
	type ProjectChoice,
	pagesAndApiHead,
} from "./pages-and-api-head.ts";
import { panel } from "./panel.ts";
import { TakesFold } from "./takes-fold.ts";
import { TimeText } from "./time-text.ts";

const METHOD_COLOURS: Readonly<Record<AddressMethod, string>> = {
	GET: "blue",
	POST: "amber",
};

// The page of pages and API: every page and every address the portal answers
// at, each with its line, as of when it was loaded, made from what GET
// /addresses answers. Its links open the answers of the chosen project. An
// address of the API that takes a query or a body, or has an answer, has a
// fold with what it takes and answers, and every address with a method a
// mark that copies it.
export class PagesAndApiView {
	readonly #answer: AddressesAnswer;
	readonly #choice: ProjectChoice;
	readonly #times: TimeText;
	readonly #codes: AddressCode;
	readonly #folds: TakesFold;

	constructor(
		answer: AddressesAnswer,
		choice: ProjectChoice,
		timeZone: string,
	) {
		this.#answer = answer;
		this.#choice = choice;
		this.#times = new TimeText(timeZone, answer.asOf);
		this.#codes = new AddressCode(choice.chosen?.key);
		this.#folds = new TakesFold(this.#codes);
	}

	render(): Html {
		return framedPage({
			title: PAGES_AND_API,
			main: html`${pagesAndApiHead(this.#times, this.#answer, this.#choice)}
${this.#pagesPanel()}
${this.#apiPanel()}
${this.#othersPanel()}
${this.#noLinePanel()}
${copyScript()}`,
			mainClass: "wide",
		});
	}

	#pagesPanel(): Html {
		const { pages } = this.#answer;
		return panel(
			countedHeading("Pages", pages.length),
			html`<table class="addresses">
<thead><tr><th>Page</th><th>Address</th><th>What it shows</th></tr></thead>
<tbody>${pages.map((page) => this.#pageRow(page))}</tbody>
</table>`,
		);
	}

	#pageRow({ name, address, what }: PageAddressAnswer): Html {
		const code = this.#codes.render({ method: "GET", address });
		return html`<tr><td><strong>${name}</strong></td><td>${code}</td><td>${what}</td></tr>`;
	}

	#apiPanel(): Html {
		const rows = this.#answer.api.map((group) => this.#groupRows(group));
		return panel(
			countedHeading("API", apiCountOf(this.#answer)),
			html`<p class="muted small">${methodMark("GET")} reads and changes nothing. ${methodMark("POST")} writes: it takes JSON, and the agents' tools and the scripts call it.</p>
<p class="muted small">Every GET of a project also takes the query <code>session</code>, a session's number: the read then counts as that session's sign of life.</p>
${addressesTable(rows)}`,
		);
	}

	#groupRows({ group, addresses }: GroupAnswer): Html {
		return html`<tr class="group"><th colspan="3">${group} <span class="muted count">${addresses.length}</span></th></tr>
${addresses.map((address) => this.#addressRow(address))}`;
	}

	#othersPanel(): Html {
		const { others } = this.#answer;
		const rows = others.map((address) => this.#addressRow(address));
		return panel(
			countedHeading("For agents and Claude Code", others.length),
			addressesTable(rows),
		);
	}

	#addressRow(address: AddressAnswer): Html {
		return html`<tr>${this.#methodAndAddress(address)}<td>${this.#folds.render(address)}</td></tr>`;
	}

	// Only when some route has no line yet.
	#noLinePanel(): Html {
		const { noLine } = this.#answer;
		if (noLine.length === 0) {
			return html``;
		}
		const rows = noLine.map(
			(address) => html`<tr>${this.#methodAndAddress(address)}</tr>`,
		);
		return panel(
			countedHeading("With no line yet", noLine.length),
			html`<table class="addresses">
<thead><tr><th></th><th>Address</th></tr></thead>
<tbody>${rows}</tbody>
</table>`,
		);
	}

	// The address is followed by the mark that copies it.
	#methodAndAddress(address: ShownAddress): Html {
		const mark = copyMark(this.#codes.withProject(address.address));
		return html`<td class="method-cell">${methodMark(address.method)}</td><td>${this.#codes.render(address)}${mark}</td>`;
	}
}

function addressesTable(rows: readonly Html[]): Html {
	return html`<table class="addresses">
<thead><tr><th></th><th>Address</th><th>What it does</th></tr></thead>
<tbody>${rows}</tbody>
</table>`;
}

function methodMark(method: AddressMethod): Html {
	return html`<span class="mark ${METHOD_COLOURS[method]} method">${method}</span>`;
}
