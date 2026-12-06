import { type Html, html } from "./html.ts";

// A section's heading, followed by its count, muted, when it has something.
export function countedHeading(name: string, count: number): Html {
	if (count === 0) {
		return html`<h2>${name}</h2>`;
	}
	return html`<h2>${name} <span class="count">${count}</span></h2>`;
}
