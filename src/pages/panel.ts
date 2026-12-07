import { type Html, html } from "./html.ts";

// A section of the Activity page, the Project page and the Item page: its title
// in a bar across the top, and its content under the bar. A panel may take one
// more class, such as the Item page's closing note.
export function panel(heading: Html, content: Html, extraClass?: string): Html {
	const className = extraClass === undefined ? "panel" : `panel ${extraClass}`;
	return html`<section class="${className}"><h2>${heading}</h2><div class="panel-body">
${content}
</div></section>`;
}
