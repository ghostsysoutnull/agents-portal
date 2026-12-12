import {
	docOf,
	type HelpBlock,
	type HelpDoc,
	type HelpPanel,
} from "./help-blocks.ts";
import type { HelpInline } from "./help-inline.ts";
import { type Html, html } from "./html.ts";
import { panel } from "./panel.ts";

// The text of a help page as HTML: the lead, then a panel for each `## `.
export class HelpText {
	readonly #inline: HelpInline;
	readonly #doc: HelpDoc;

	constructor(text: string, inline: HelpInline) {
		this.#inline = inline;
		this.#doc = docOf(text);
	}

	// The first block of the doc, when it is a paragraph, is the lead. The
	// other blocks before the first heading stand above the panels.
	render(): Html {
		const [first, ...others] = this.#doc.above;
		const aboveWithoutLead =
			first?.kind === "paragraph" ? others : this.#doc.above;
		const lead =
			first?.kind === "paragraph"
				? html`<p class="lead">${this.#inline.render(first.text)}</p>`
				: html``;
		return html`${lead}
${this.#renderBlocks(aboveWithoutLead)}
${this.#doc.panels.map((one) => this.#renderPanel(one))}`;
	}

	#renderPanel({ heading, blocks }: HelpPanel): Html {
		return panel(this.#inline.render(heading), this.#renderBlocks(blocks));
	}

	// A paragraph right after a table is a remark on it.
	#renderBlocks(blocks: readonly HelpBlock[]): Html {
		return html`${blocks.map((block, index) =>
			block.kind === "paragraph" && blocks[index - 1]?.kind === "table"
				? html`<p class="muted small">${this.#inline.render(block.text)}</p>`
				: this.#renderBlock(block),
		)}`;
	}

	#renderBlock(block: HelpBlock): Html {
		switch (block.kind) {
			case "code":
				return html`<pre><code>${block.lines.join("\n")}</code></pre>`;
			case "table":
				return this.#renderTable(block);
			case "list":
				return html`<ul>${block.entries.map((entry) => html`<li>${this.#inline.render(entry)}</li>`)}</ul>`;
			case "paragraph":
				return html`<p>${this.#inline.render(block.text)}</p>`;
		}
	}

	#renderTable({
		headings,
		rows,
	}: Extract<HelpBlock, { kind: "table" }>): Html {
		const className =
			headings.length === THREE_COLUMNS ? html` class="three"` : html``;
		return html`<table${className}>
<thead><tr>${headings.map((cell) => html`<th>${this.#inline.render(cell)}</th>`)}</tr></thead>
<tbody>
${rows.map((row) => this.#renderRow(row))}
</tbody>
</table>`;
	}

	#renderRow(row: readonly string[]): Html {
		return html`<tr>${row.map((cell) => html`<td>${this.#inline.render(cell)}</td>`)}</tr>`;
	}
}

const THREE_COLUMNS = 3;
