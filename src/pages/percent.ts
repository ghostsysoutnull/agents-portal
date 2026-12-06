export const PERCENT = 100;

// Floating point holds most decimal fractions a hair off, so that 0.285 of 1
// comes out as 28.499999999999996 percent. At twelve significant digits that
// hair is gone, and a half is a half as a human reads it.
const SIGNIFICANT_DIGITS = 12;

// The part as a percentage of the whole, rounded to the nearest of so many
// decimals, a half upward.
export function percentOf(
	part: number,
	whole: number,
	decimals: number,
): number {
	const scale = 10 ** decimals;
	const scaled = (part / whole) * PERCENT * scale;
	return Math.round(Number(scaled.toPrecision(SIGNIFICANT_DIGITS))) / scale;
}
