import { moneyText } from "../money-text.ts";
import { type Html, html } from "./html.ts";
import type { TimelineSpendingAnswer } from "./timeline-answer.ts";
import { figureText } from "./timeline-spending-text.ts";

const NO_REQUEST_YET = "No model request of this session is recorded yet.";

// The last part of a lane's head: how fast its session spends now. A session
// with no model request at all has no figure: its money is not known.
export function laneSpending(
	spending: TimelineSpendingAnswer | undefined,
): Html {
	if (spending === undefined) {
		return html`<span class="sp-rate muted" title="${NO_REQUEST_YET}">no data</span>`;
	}
	const classes =
		spending.costUsd === 0 ? "sp-rate muted sp-none" : "sp-rate muted";
	const title = `${figureText(spending)}, in the last 60 seconds`;
	return html`<span class="${classes}" title="${title}"><strong>${moneyText(spending.costUsd)}</strong> a minute</span>`;
}
