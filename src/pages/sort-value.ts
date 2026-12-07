import { type Html, html } from "./html.ts";
import { percentOf } from "./percent.ts";
import { isUnderOnePercent } from "./quality-text.ts";

// What a cell of the Quality page is sorted by, which is not its text: a
// number, or a word, lowercased. A cell with none goes last. A number and a
// word have attributes of their own, so that the script never guesses which
// a value is: a commit id such as "1234e56" is a word.
export type SortValue = number | string | undefined;

// A share of "under 1%" sorts below 1.
const UNDER_ONE_PERCENT_VALUE = 0.5;
const WHOLE_PERCENT = 0;

// A work item not done yet is later than every time. Finite, so that two of
// them compare as equal.
export const LATER_THAN_ANY_TIME = Number.MAX_SAFE_INTEGER;

// The attribute that gives a cell its value for the script of the page, or
// nothing for none.
export function sortAttribute(value: SortValue): Html {
	if (value === undefined) {
		return html``;
	}
	return typeof value === "number"
		? html` data-sort="${value}"`
		: html` data-sort-word="${value}"`;
}

export function wordValue(text: string): string {
	return text.toLowerCase();
}

// A time sorts as the moment it is, so that a time of today comes after any
// date before it.
export function timeValue(time: string): number {
	return Temporal.Instant.from(time).epochMilliseconds;
}

// An id sorts by its number: AP-9 before AP-10.
export function idValue(id: string): number {
	return Number(id.slice(id.lastIndexOf("-") + 1));
}

// A part of a whole in whole percent, as the share is written.
export function shareValue(part: number, whole: number): number {
	return isUnderOnePercent(part, whole)
		? UNDER_ONE_PERCENT_VALUE
		: percentOf(part, whole, WHOLE_PERCENT);
}

// No data is not zero: a figure of nothing has no value.
export function valueUnlessZero(figure: number): SortValue {
	return figure === 0 ? undefined : figure;
}
