import { sum } from "./sum.ts";

const DOLLARS = new Intl.NumberFormat("en-US", {
	style: "currency",
	currency: "USD",
});

const CENT = 0.01;

// Dollars with two decimals, such as $3.52. Less than a cent that is not zero
// would read as nothing spent, so it reads "under $0.01".
export function moneyText(usd: number): string {
	if (usd > 0 && usd < CENT) {
		return `under ${DOLLARS.format(CENT)}`;
	}
	return DOLLARS.format(usd);
}

type Priced = { readonly costUsd: number };

// The money of some usage, summed over its totals.
export function moneyOf(usage: readonly Priced[]): string {
	return moneyText(costOf(usage));
}

export function costOf(usage: readonly Priced[]): number {
	return sum(usage.map(({ costUsd }) => costUsd));
}
