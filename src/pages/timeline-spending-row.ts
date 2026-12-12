import { moneyText } from "../money-text.ts";
import { isSpendingKnown } from "../spending-known.ts";
import { type Html, html } from "./html.ts";
import type { TimelineAnswer } from "./timeline-answer.ts";
import type { TimelineGround } from "./timeline-ground.ts";
import { nowTitle, type SpendingWords } from "./timeline-spending-text.ts";
import { highestCostOf, SpendingTrace } from "./timeline-spending-trace.ts";

// The row "spending", under the clock times: the panel's spending over the
// window, how high it went, and its figure of now on the right.
export class SpendingRow {
	readonly #ground: TimelineGround;
	readonly #words: SpendingWords;
	readonly #trace: SpendingTrace;

	constructor(ground: TimelineGround, words: SpendingWords) {
		this.#ground = ground;
		this.#words = words;
		this.#trace = new SpendingTrace(ground);
	}

	render(answer: TimelineAnswer): Html {
		const { tickLines } = this.#ground;
		if (!isSpendingKnown(answer)) {
			return rowOf({
				label: html`spending`,
				plot: html`<div class="tl-drift">${tickLines}</div>`,
				last: html`<div class="tl-last"><span class="muted">no data</span></div>`,
			});
		}
		const { now } = answer.spending;
		return rowOf({
			label: html`spending<span class="sp-peak">at most ${moneyText(highestCostOf(answer.spending))} a minute</span>`,
			plot: html`<i class="sp-base"></i><div class="tl-drift">${tickLines}${this.#trace.render(answer)}</div>`,
			last: html`<div class="tl-last sp-figure" title="${nowTitle(now, this.#words)}">${nowFigure(now.costUsd)}</div>`,
		});
	}
}

const UNDER_A_CENT = "under";

// Such as "$2.67 a min". Less than a cent reads "under $0.01" alone, which
// with " a min" would run past the panel's right edge.
function nowFigure(costUsd: number): Html {
	const money = moneyText(costUsd);
	if (money.startsWith(UNDER_A_CENT)) {
		return html`${money}`;
	}
	return html`${money}<span class="muted" style="font-weight:400"> a min</span>`;
}

function rowOf({
	label,
	plot,
	last,
}: {
	readonly label: Html;
	readonly plot: Html;
	readonly last: Html;
}): Html {
	return html`<div class="tl-row sp-row"><div class="tl-label muted">${label}</div><div class="tl-plot">${plot}</div>${last}</div>`;
}
