import { lengthText } from "../length-text.ts";
import { type Html, html } from "./html.ts";
import { panel } from "./panel.ts";
import { countedText, percentTwoDecimalsText } from "./quality-text.ts";
import type { OverheadAnswer, SessionDetailAnswer } from "./session-answer.ts";
import { spentText } from "./spent-text.ts";
import { tokensFigure } from "./tokens-figure.ts";

const NO_DATA = "no data";

// What the session cost and how long it worked and waited, what was spent on
// no work item, and the portal's own share of its tokens. When no run of the
// session has a report there is no data, which is not the same as none.
export function sessionTimeSection({
	runs,
	time,
	unassigned,
	overhead,
}: Pick<
	SessionDetailAnswer,
	"runs" | "time" | "unassigned" | "overhead"
>): Html {
	const hasData = runs.some((run) => run.lastReportAt !== undefined);
	const unassignedSpent = spentText(
		{ usage: unassigned, workingMs: time.unassignedWorkingMs },
		tokensFigure,
	);
	return panel(
		html`Cost and time`,
		html`<p>Working time: ${hasData ? lengthText(time.workingMs) : NO_DATA}. Waiting: ${hasData ? lengthText(time.waitingMs) : NO_DATA}.</p>
<p>On no work item: ${hasData ? unassignedSpent : NO_DATA}.</p>
<p>The portal's own share of its tokens: ${portalShareText(overhead)}.</p>`,
	);
}

// Such as "1.20% of its tokens (estimate), 4 calls". It has no data while the
// session has no tokens.
function portalShareText({ calls, estimatedShare }: OverheadAnswer): string {
	if (estimatedShare === undefined) {
		return NO_DATA;
	}
	if (calls === 0) {
		return "no calls";
	}
	const share = percentTwoDecimalsText(estimatedShare, 1);
	return `${share} (estimate), ${countedText(calls, "call", "calls")}`;
}
