import type { AddressCode } from "./address-code.ts";
import type {
	AddressMethod,
	NoLineAnswer,
	TakesAnswer,
} from "./addresses-answer.ts";
import {
	type CopiedText,
	copyAddressButton,
	copyButton,
} from "./copy-buttons.ts";
import { type Html, html } from "./html.ts";

const JSON_INDENT = 2;

// A part still to fill, such as {item}: curl takes braces for a pattern of
// its own unless it is told not to with -g.
const PART_LEFT = /[{}]/;

// The request an address's samples make: its method and its address with
// the chosen project's key, the query's sample after a ?, and the body's
// sample as JSON on the next lines.
export class RequestSample {
	readonly #method: AddressMethod;
	readonly #address: string;
	readonly #link: string | undefined;
	readonly #body: string | undefined;

	constructor(
		{ method, address }: NoLineAnswer,
		{ query, body }: TakesAnswer,
		codes: AddressCode,
	) {
		const queryText = query === undefined ? "" : `?${queryOf(query.sample)}`;
		const openable = codes.findOpenable(address);
		this.#method = method;
		this.#address = `${codes.withProject(address)}${queryText}`;
		this.#link =
			method === "GET" && openable !== undefined
				? `${openable}${queryText}`
				: undefined;
		this.#body =
			body === undefined
				? undefined
				: JSON.stringify(body.sample, null, JSON_INDENT);
	}

	render(): Html {
		return html`<div class="takes-label">Sample ${this.#copyButtons()}</div><pre class="request">${this.#method} ${this.#addressPart()}${this.#bodyPart()}</pre>`;
	}

	#addressPart(): Html {
		return this.#link === undefined
			? html`${this.#address}`
			: html`<a href="${this.#link}">${this.#address}</a>`;
	}

	#bodyPart(): Html {
		return this.#body === undefined ? html`` : html`\n${this.#body}`;
	}

	// Copy address for a GET, Copy body for a POST, and Copy as curl.
	#copyButtons(): Html {
		const curl = copyButton(
			"Copy as curl",
			"Copy a curl command",
			this.#curl(),
		);
		const first =
			this.#method === "GET"
				? copyAddressButton(this.#address)
				: copyButton("Copy body", "Copy the body", { start: this.#body });
		return html`${first}${curl}`;
	}

	// A command that stays whole: a ' inside the address is written %27, and
	// one inside the body '\''.
	#curl(): CopiedText {
		const curl = PART_LEFT.test(this.#address) ? "curl -g" : "curl";
		const address = this.#address.replaceAll("'", "%27");
		if (this.#body === undefined) {
			return { start: `${curl} '`, address, end: "'" };
		}
		const body = this.#body.replaceAll("'", "'\\''");
		return {
			start: `${curl} -X POST '`,
			address,
			end: `' \\\n  -H 'Content-Type: application/json' \\\n  -d '${body}'`,
		};
	}
}

// Each value written as an address needs it.
function queryOf(sample: unknown): string {
	return Object.entries(sample ?? {})
		.map(
			([name, value]) =>
				`${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`,
		)
		.join("&");
}
