import { moneyText } from "../money-text.ts";
import { isSpendingKnown } from "../spending-known.ts";
import { type Html, html } from "./html.ts";
import type { TimelineAnswer } from "./timeline-answer.ts";
import { nowTitle, type SpendingWords } from "./timeline-spending-text.ts";
import { countText } from "./tokens-figure.ts";

// The largest figure of the panel, at the right of its switches: how fast the
// project, or every project, spends now.
export function spendingNow(
	answer: TimelineAnswer,
	words: SpendingWords,
): Html {
	if (!isSpendingKnown(answer)) {
		return html`<span class="sp-now muted">${words.nowLabel}: no data</span>`;
	}
	const { now } = answer.spending;
	return html`<span class="sp-now" title="${nowTitle(now, words)}"><span class="muted">${words.nowLabel}</span> <strong>${moneyText(now.costUsd)}</strong> a minute <span class="muted">(estimate)</span><span class="sp-sep">·</span><span class="sp-out">${countText(now.outputTokens)}</span> output tokens a minute</span>`;
}
