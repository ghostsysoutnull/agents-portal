import { moneyText } from "../money-text.ts";
import type {
	TimelineAnswer,
	TimelineSpendingAnswer,
} from "./timeline-answer.ts";
import { requestsText } from "./timeline-requests-text.ts";
import { countText } from "./tokens-figure.ts";

// Nothing of the spending is known when no request was made in the last 60
// seconds, none in the window, and no live session has made one at all.
export function isSpendingKnown({
	spending,
	sessions,
}: TimelineAnswer): boolean {
	return (
		spending.now.requests > 0 ||
		spending.trace.length > 0 ||
		sessions.some((session) => session.spending !== undefined)
	);
}

// Such as "$0.45 a minute (estimate) · 5,800 output tokens a minute · 7 model
// requests".
export function figureText({
	costUsd,
	outputTokens,
	requests,
}: TimelineSpendingAnswer): string {
	return [
		`${moneyText(costUsd)} a minute (estimate)`,
		`${countText(outputTokens)} output tokens a minute`,
		requestsText(requests),
	].join(" · ");
}

// What the project's figure of now counts, for under the pointer.
export function nowTitle({ requests }: TimelineSpendingAnswer): string {
	if (requests === 0) {
		return "No model request was made in the last 60 seconds.";
	}
	return `The estimated money and the output tokens of the ${requestsText(requests)} made in the last 60 seconds, by every session of the project and its sub-agents.`;
}
