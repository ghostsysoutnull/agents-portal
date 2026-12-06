import type { UsageTotal } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import { tokenCountOf } from "./token-count.ts";

const COUNT_FORMAT = new Intl.NumberFormat("en-US");

// A count with its thousands separated, such as 39,857.
export function countText(count: number): string {
	return COUNT_FORMAT.format(count);
}

// The tokens of some usage as one figure, the sum of the four kinds, with
// each kind shown on demand.
export function tokensFigure(usage: readonly UsageTotal[]): Html {
	const input = sumOf(usage, (total) => total.inputTokens);
	const output = sumOf(usage, (total) => total.outputTokens);
	const cacheRead = sumOf(usage, (total) => total.cacheReadTokens);
	const cacheCreation = sumOf(usage, (total) => total.cacheCreationTokens);
	const kinds = [
		`input ${countText(input)}`,
		`output ${countText(output)}`,
		`cache read ${countText(cacheRead)}`,
		`cache creation ${countText(cacheCreation)}`,
	].join(", ");
	const sum = tokenCountOf({
		inputTokens: input,
		outputTokens: output,
		cacheReadTokens: cacheRead,
		cacheCreationTokens: cacheCreation,
	});
	return html`<span title="${kinds}">${countText(sum)}</span>`;
}

function sumOf(
	usage: readonly UsageTotal[],
	tokens: (total: UsageTotal) => number,
): number {
	return usage.reduce((sum, total) => sum + tokens(total), 0);
}
