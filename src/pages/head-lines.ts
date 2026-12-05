import { type Html, html } from "./html.ts";
import { projectPath } from "./project-paths.ts";
import type { TimeText } from "./time-text.ts";

// Lines that the heads of more than one page have.

// When the page was loaded, from the time of the answer.
export function asOfLine(times: TimeText, asOf: string): Html {
	return html`<p class="muted">As of <span class="time">${times.clockTime(asOf)}</span>. Reload to see it as it is now.</p>`;
}

export function projectLinkLine(project: string): Html {
	return html`<p><a href="${projectPath(project)}">${project}</a></p>`;
}

// With its line breaks kept.
export function descriptionLine(text: string): Html {
	return text === ""
		? html`<p class="muted">No description.</p>`
		: html`<p class="text">${text}</p>`;
}
