// One sort of what does not fit an order, with the numbers or the ids of that
// sort.
export type MisfitSort = readonly [
	sort: string,
	misfits: readonly (number | string)[],
];

// Such as "The order must ... Named twice: 3. Not a slice: 4." A sort with
// nothing in it is left out of the line.
export function misfitsLine(
	rule: string,
	sorts: readonly MisfitSort[],
): string {
	const parts = sorts
		.filter(([, misfits]) => misfits.length > 0)
		.map(([sort, misfits]) => `${sort}: ${misfits.join(", ")}.`);
	return [rule, ...parts].join(" ");
}
