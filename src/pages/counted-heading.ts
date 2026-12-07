import { type Html, html } from "./html.ts";

// A section's title for its panel's bar, followed by its count, muted, when it
// has something.
export function countedHeading(name: string, count: number): Html {
	if (count === 0) {
		return html`${name}`;
	}
	return html`${name} <span class="count">${count}</span>`;
}
