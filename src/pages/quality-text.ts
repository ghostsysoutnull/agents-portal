import { type Html, html } from "./html.ts";
import { PERCENT, percentOf } from "./percent.ts";
import { countText } from "./tokens-figure.ts";

// Missing data is not zero.
export const NO_DATA: Html = html`<span class="muted">no data</span>`;

const UNDER_ONE_PERCENT = "under 1%";
const UNDER_A_HUNDREDTH = "under 0.01%";
const WHOLE_PERCENT = 0;
const TWO_DECIMALS = 2;

// The word that goes with a count: "1 fault caught", "2 faults caught".
export function nounText(count: number, one: string, many: string): string {
	return count === 1 ? one : many;
}

export function countedText(count: number, one: string, many: string): string {
	return `${countText(count)} ${nounText(count, one, many)}`;
}

// The part of the whole in whole percent, such as "37%". A part above 0 that
// rounds to 0 reads "under 1%".
export function wholePercentText(part: number, whole: number): string {
	return isUnderOnePercent(part, whole)
		? UNDER_ONE_PERCENT
		: `${percentOf(part, whole, WHOLE_PERCENT)}%`;
}

export function isUnderOnePercent(part: number, whole: number): boolean {
	return part > 0 && percentOf(part, whole, WHOLE_PERCENT) === 0;
}

// With two decimals, both written, such as "1.50%". A part above 0 that
// rounds to 0.00 reads "under 0.01%".
export function percentTwoDecimalsText(part: number, whole: number): string {
	const percent = percentOf(part, whole, TWO_DECIMALS);
	return part > 0 && percent === 0
		? UNDER_A_HUNDREDTH
		: `${percent.toFixed(TWO_DECIMALS)}%`;
}

// Such as "0.20", rounded as a percentage is.
export function perItemText(count: number, itemsDone: number): string {
	return (percentOf(count, itemsDone, WHOLE_PERCENT) / PERCENT).toFixed(
		TWO_DECIMALS,
	);
}
