import { moneyText } from "../money-text.ts";
import { type Html, html } from "./html.ts";
import type { TimelineAnswer } from "./timeline-answer.ts";
import { isSpendingKnown, nowTitle } from "./timeline-spending-text.ts";
import { countText } from "./tokens-figure.ts";

// The largest figure of the panel, at the right of its switches: how fast the
// project spends now.
export function spendingNow(answer: TimelineAnswer): Html {
	if (!isSpendingKnown(answer)) {
		return html`<span class="sp-now muted">Spending now: no data</span>`;
	}
	const { now } = answer.spending;
	return html`<span class="sp-now" title="${nowTitle(now)}"><span class="muted">Spending now</span> <strong>${moneyText(now.costUsd)}</strong> a minute <span class="muted">(estimate)</span><span class="sp-sep">·</span><span class="sp-out">${countText(now.outputTokens)}</span> output tokens a minute</span>`;
}
