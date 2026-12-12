import type { AddressCode } from "./address-code.ts";
import type {
	AddressAnswer,
	FieldAnswer,
	TakenPartAnswer,
	TakesAnswer,
} from "./addresses-answer.ts";
import { type Html, html } from "./html.ts";
import { RequestSample } from "./request-sample.ts";
import { takesTipOf } from "./takes-tip.ts";

// An arrow in a box, which points down once the fold is open.
const MORE_ARROW = html`<span class="more"><svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;

// The line of an address's row. For an address that takes a query or a body,
// a click on the line opens a fold with what it takes: for a query and then
// for a body, the table of its fields and the rules across them; then the
// request its samples make.
export class TakesFold {
	readonly #codes: AddressCode;

	constructor(codes: AddressCode) {
		this.#codes = codes;
	}

	render(address: AddressAnswer): Html {
		const { what, takes } = address;
		if (takes === undefined) {
			return html`${what}`;
		}
		const tip = `${takesTipOf(takes)}. Click for what it takes.`;
		const sample = new RequestSample(address, takes, this.#codes);
		return html`<details class="takes"><summary title="${tip}"><span class="what">${what}</span>${MORE_ARROW}</summary>${partsOf(takes)}${sample.render()}</details>`;
	}
}

function partsOf({ query, body }: TakesAnswer): Html {
	return html`${query === undefined ? html`` : partOf("Query", query)}${body === undefined ? html`` : partOf("Field", body)}`;
}

// The table, when there are fields, and under "Also" the rules across them,
// when there are any.
function partOf(head: string, { fields, rules }: TakenPartAnswer): Html {
	const table =
		fields.length === 0
			? html``
			: html`<table class="fields"><thead><tr><th>${head}</th><th>What fits</th><th>Needed</th></tr></thead><tbody>${fields.map(fieldRow)}</tbody></table>`;
	const also =
		rules.length === 0
			? html``
			: html`<div class="takes-label">Also</div><ul class="also">${rules.map((rule) => html`<li>${rule}</li>`)}</ul>`;
	return html`${table}${also}`;
}

function fieldRow({
	name,
	fits,
	values = [],
	needed,
	rule,
}: FieldAnswer): Html {
	const valuesHtml = values.map(
		(value) => html` <code>${String(value)}</code>`,
	);
	const ruleHtml =
		rule === undefined ? html`` : html`<div class="muted rule">${rule}</div>`;
	const neededHtml = needed
		? html`<strong>yes</strong>`
		: html`<span class="muted">no</span>`;
	return html`<tr><td><code>${name}</code></td><td>${fits}${valuesHtml}${ruleHtml}</td><td>${neededHtml}</td></tr>`;
}
