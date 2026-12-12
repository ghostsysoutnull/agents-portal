import type { HelpAnswer, HelpListEntry } from "./help-answer.ts";
import { HelpInline } from "./help-inline.ts";
import { HelpText } from "./help-text.ts";
import { type Html, html } from "./html.ts";
import { framedPage } from "./page-frame.ts";
import { pagesRow } from "./pages-row.ts";
import { helpPagePath } from "./project-paths.ts";

// A help page, made from what GET /api/help/{page} answers: its head, the
// list of the help pages at the left, and its text. It shows no "As of": it
// shows nothing of the record.
export class HelpView {
	readonly #answer: HelpAnswer;

	constructor(answer: HelpAnswer) {
		this.#answer = answer;
	}

	render(): Html {
		const { title } = this.#answer.page;
		return framedPage({
			title: `Help: ${title}`,
			main: html`${this.#head()}
<div class="help">
${this.#list()}
<div class="help-text">
${this.#text()}
${this.#next()}
</div>
</div>`,
			mainClass: "wide",
		});
	}

	#head(): Html {
		const { pages, page } = this.#answer;
		const number = pages.findIndex(({ name }) => name === page.name) + 1;
		return html`<header class="page-head project-head">
${pagesRow({ marked: "help" })}
<div class="title">
<h1>${page.title}</h1>
<div class="muted small"><p>Help <span class="muted">·</span> page ${number} of ${pages.length}</p></div>
</div>
</header>`;
	}

	#list(): Html {
		const entries = this.#answer.pages.map((entry) => this.#listEntry(entry));
		return html`<nav class="help-list" aria-label="Help pages">
<h2>Help</h2>
<ol>
${entries}
</ol>
</nav>`;
	}

	#listEntry({ name, title }: HelpListEntry): Html {
		return name === this.#answer.page.name
			? html`<li><span class="here" aria-current="page">${title}</span></li>`
			: html`<li><a href="${helpPagePath(name)}">${title}</a></li>`;
	}

	#text(): Html {
		const names = new Set(this.#answer.pages.map(({ name }) => name));
		return new HelpText(this.#answer.page.text, new HelpInline(names)).render();
	}

	// Under the last panel; the last help page has none.
	#next(): Html {
		const { pages, page } = this.#answer;
		const next = pages[pages.findIndex(({ name }) => name === page.name) + 1];
		return next === undefined
			? html``
			: html`<p class="muted small">Next: <a href="${helpPagePath(next.name)}">${next.title}</a></p>`;
	}
}
