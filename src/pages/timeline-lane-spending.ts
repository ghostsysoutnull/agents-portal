import { moneyText } from "../money-text.ts";
import { type Html, html } from "./html.ts";
import type { TimelineSpendingAnswer } from "./timeline-answer.ts";
import { figureText } from "./timeline-spending-text.ts";

const NO_REQUEST_YET = "No model request of this session is recorded yet.";
const NO_REQUEST_IN_VIEW = "No model request of this project is in view.";

// The last part of a lane's head: how fast its session spends now. A session
// with no model request at all has no figure: its money is not known.
export function laneSpending(
	spending: TimelineSpendingAnswer | undefined,
): Html {
	return rateFigure(spending, NO_REQUEST_YET);
}

// The last part of a project's bar on the page of all projects, written as a
// lane's figure is.
export function projectSpending(
	spending: TimelineSpendingAnswer | undefined,
): Html {
	return rateFigure(spending, NO_REQUEST_IN_VIEW);
}

function rateFigure(
	spending: TimelineSpendingAnswer | undefined,
	unknownTitle: string,
): Html {
	if (spending === undefined) {
		return html`<span class="sp-rate muted" title="${unknownTitle}">no data</span>`;
	}
	const classes =
		spending.costUsd === 0 ? "sp-rate muted sp-none" : "sp-rate muted";
	const title = `${figureText(spending)}, in the last 60 seconds`;
	return html`<span class="${classes}" title="${title}"><strong>${moneyText(spending.costUsd)}</strong> a minute</span>`;
}
