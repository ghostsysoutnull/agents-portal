import { type Html, html } from "./html.ts";
import { projectPath } from "./project-paths.ts";
import type { TimeText } from "./time-text.ts";

// Lines that the heads of more than one page have.

// When the page was loaded, from the time of the answer.
export function asOfLine(times: TimeText, asOf: string): Html {
	return html`<p class="muted">${asOfSentence(times, asOf)}</p>`;
}

export function asOfSentence(times: TimeText, asOf: string): Html {
	return html`As of <span class="time">${times.clockTime(asOf)}</span>. Reload to see it as it is now.`;
}

export function projectLinkLine(project: string): Html {
	return html`<p>${projectLink(project)}</p>`;
}

export function projectLink(project: string): Html {
	return html`<a href="${projectPath(project)}">${project}</a>`;
}

// With its line breaks kept.
export function descriptionLine(text: string): Html {
	return text === "" ? noDescriptionLine() : html`<p class="text">${text}</p>`;
}

export function noDescriptionLine(): Html {
	return html`<p class="muted">No description.</p>`;
}
