// The item at a place of the list, which must be there.
export function itemAt<Item>(items: readonly Item[], place: number): Item {
	const item = items[place];
	if (item === undefined) {
		throw new RangeError(
			`There is no item at place ${place} of ${items.length}`,
		);
	}
	return item;
}
