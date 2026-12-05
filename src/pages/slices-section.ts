import { type Html, html } from "./html.ts";
import { sliceStateMark } from "./marks.ts";
import type { SliceCounts, SliceSummary } from "./slice-answer.ts";
import { titledSliceLink, totalOf } from "./slice-text.ts";

const PERCENT = 100;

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
<table>
<thead><tr><th>Slice</th><th>What you see or do</th><th>State</th><th>Work items</th></tr></thead>
<tbody>${slices.map(
		(slice) =>
			html`<tr><td>${titledSliceLink(project, slice)}</td><td>${slice.title}</td><td>${sliceStateMark(slice.state)}</td><td class="number">${progressCell(slice.counts)}</td></tr>
`,
	)}</tbody>
</table>`;
}

// Such as "4 of 5", with a bar filled as far as the work items are done, or
// "no work items".
function progressCell(counts: SliceCounts): Html {
	const total = totalOf(counts);
	if (total === 0) {
		return html`<span class="muted">no work items</span>`;
	}
	const donePercent = Math.round((counts.done / total) * PERCENT);
	return html`${counts.done} of ${total}<span class="bar"><span class="bar-filled" style="width:${donePercent}%"></span></span>`;
}
