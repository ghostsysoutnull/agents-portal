import { type Html, html } from "./html.ts";
import type { SliceSummary } from "./slice-answer.ts";
import { sliceLink, standingText } from "./slice-text.ts";

// The project's slices in their order, each linked to its Slice page, with its
// title, its state and how far it is.
export function slicesSection(
	project: string,
	slices: readonly SliceSummary[],
): Html {
	if (slices.length === 0) {
		return html`<h2>Slices</h2>
<p class="muted">No slices.</p>`;
	}
	return html`<h2>Slices</h2>
<ul>${slices.map(
		(slice) =>
			html`<li><strong>${sliceLink(project, slice.number)}</strong> ${slice.title}, <span class="muted">${standingText(slice)}</span></li>
`,
	)}</ul>`;
}
