import { lengthText } from "../length-text.ts";
import { type Html, html } from "./html.ts";
import {
	countedText,
	percentTwoDecimalsText,
	wholePercentText,
} from "./quality-text.ts";
import { spentText } from "./spent-text.ts";
import { tokenCountOfUsage } from "./token-count.ts";
import { countText } from "./tokens-figure.ts";
import type { TotalsAnswer } from "./totals-answer.ts";

// The five lines under the figures in one tinted box, each with its name and
// a colon.
export function qualityLines(answer: TotalsAnswer): Html {
	const lines = [
		["Caught in review:", caughtInReviewText(answer)],
		["Fixing defects:", fixingDefectsText(answer)],
		["Rework, at least:", spentText(answer.rework, plainTokens)],
		["Not assigned to a work item:", unassignedText(answer)],
		["The portal's own share:", portalShareText(answer)],
	] as const;
	return html`<div class="summary"><ul class="lines">${lines.map(
		([name, text]) => html`<li>${name} ${text}.</li>
`,
	)}</ul></div>`;
}

function plainTokens(usage: TotalsAnswer["usage"]): string {
	return countText(tokenCountOfUsage(usage));
}

function caughtInReviewText({
	faultsCaught,
	defectsFound,
}: TotalsAnswer): string {
	const found = faultsCaught + defectsFound;
	if (found === 0) {
		return "nothing found yet";
	}
	const faults = countedText(faultsCaught, "fault caught", "faults caught");
	const defects = countedText(defectsFound, "defect found", "defects found");
	return `${wholePercentText(faultsCaught, found)}, ${faults} and ${defects}`;
}

// The share is of the working time on work items: what is not on one is out.
function fixingDefectsText({ time, defectsWorkedOn }: TotalsAnswer): string {
	const onWorkItemsMs = time.workingMs - time.unassignedWorkingMs;
	if (onWorkItemsMs <= 0) {
		return "no working time on work items";
	}
	const share = wholePercentText(time.defectWorkingMs, onWorkItemsMs);
	const length = lengthText(time.defectWorkingMs);
	const defects = countedText(defectsWorkedOn, "defect", "defects");
	return `${share} of the working time on work items, ${length} on ${defects}`;
}

function unassignedText({ unassigned, time }: TotalsAnswer): Html | string {
	const spent = { usage: unassigned, workingMs: time.unassignedWorkingMs };
	return spentText(spent, plainTokens);
}

function portalShareText({ overhead }: TotalsAnswer): string {
	if (overhead.calls === 0) {
		return "no calls";
	}
	const calls = countedText(overhead.calls, "call", "calls");
	if (overhead.estimatedShare === undefined) {
		return calls;
	}
	const share = percentTwoDecimalsText(overhead.estimatedShare, 1);
	return `${share} of the tokens (estimate), ${calls}`;
}
