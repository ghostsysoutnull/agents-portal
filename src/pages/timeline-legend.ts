import { type Html, html } from "./html.ts";
import { LEGEND_MARKS } from "./timeline-event-marks.ts";

// What the panel's drawings mean, under its lanes.
export function timelineLegend(): Html {
	const signs = LEGEND_MARKS.map(
		({ sign, word, colour }) =>
			html`<span><span class="${colour}">${sign}</span> ${word}</span> `,
	);
	return html`<div class="tl-legend muted"><span><span class="sp-swatch"></span>spending: the estimated money of the model requests of the 60 seconds before, as money a minute</span><span><span class="tl-swatch blue"><i class="tl-bar" style="top:0;bottom:0"></i></span>a run, from its start to its end</span><span><span class="tl-swatch blue"><i class="tl-cell" style="left:0;width:30%;opacity:.45"></i><i class="tl-cell" style="left:35%;width:30%;opacity:.75"></i><i class="tl-cell" style="left:70%;width:30%"></i></span>it reported in those 5 seconds, brighter with more output</span>${signs}<span><span class="tl-swatch green" style="width:.75em;margin-right:.8em"><i class="tl-head tl-reporting" style="right:0"></i></span>it reported in the last 15 seconds</span><span><span class="tl-swatch"><i class="tl-wait tl-open" style="top:0;bottom:0"></i></span><span class="tl-waits">?</span> a question waits for your answer, to its answer <span class="tl-waits">↵</span></span><span>The right edge is now. A report comes after the work it tells of.</span></div>`;
}
