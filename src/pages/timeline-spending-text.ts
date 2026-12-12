import { moneyText } from "../money-text.ts";
import type { TimelineSpendingAnswer } from "./timeline-answer.ts";
import { requestsText } from "./timeline-requests-text.ts";
import { countText } from "./tokens-figure.ts";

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

// Whose spending a panel's figures are, as their texts name it.
export type SpendingWords = {
	// Before the panel's largest figure.
	readonly nowLabel: string;
	// Whose model requests the figures of now count.
	readonly counted: string;
};

export const PROJECT_SPENDING_WORDS: SpendingWords = {
	nowLabel: "Spending now",
	counted: "every session of the project",
};

export const ALL_PROJECTS_SPENDING_WORDS: SpendingWords = {
	nowLabel: "All projects spend now",
	counted: "every session of every project",
};

// What the panel's figure of now counts, for under the pointer.
export function nowTitle(
	{ requests }: TimelineSpendingAnswer,
	{ counted }: SpendingWords,
): string {
	if (requests === 0) {
		return "No model request was made in the last 60 seconds.";
	}
	return `The estimated money and the output tokens of the ${requestsText(requests)} made in the last 60 seconds, by ${counted} and its sub-agents.`;
}
