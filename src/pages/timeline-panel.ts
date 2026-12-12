import { type Html, html } from "./html.ts";

// The panel "Timeline" as the sample writes it: the panel's own markup, with
// the drift's step on the section when it has a window.
export function timelinePanel(heading: Html, body: Html, step?: string): Html {
	const style = step === undefined ? html`` : html` style="--tl-step:${step}"`;
	return html`<section class="panel tl"${style}><h2>${heading}</h2><div class="panel-body">
${body}
</div></section>`;
}
