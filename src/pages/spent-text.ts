import { lengthText } from "../length-text.ts";
import { moneyOf } from "../money-text.ts";
import type { PricedUsageTotal } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";

// Usage and working time, as the answers have them.
export type Spent = {
	readonly usage: readonly PricedUsageTotal[];
	readonly workingMs: number;
};

// What was spent: such as "12,345 tokens, $14.15 (estimate), 35 min of working
// time", or "none recorded" for nothing. How the tokens are written is the
// caller's.
export function spentText(
	{ usage, workingMs }: Spent,
	tokensOf: (usage: Spent["usage"]) => Html | string,
): Html | string {
	if (usage.length === 0 && workingMs === 0) {
		return "none recorded";
	}
	return html`${tokensOf(usage)} tokens, ${moneyOf(usage)} (estimate), ${lengthText(workingMs)} of working time`;
}
