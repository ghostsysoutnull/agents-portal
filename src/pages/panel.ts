import { type Html, html } from "./html.ts";

// A section of the Activity page and of the Project page: its title in a bar
// across the top, and its content under the bar.
export function panel(heading: Html, content: Html): Html {
	return html`<section class="panel"><h2>${heading}</h2><div class="panel-body">
${content}
</div></section>`;
}
