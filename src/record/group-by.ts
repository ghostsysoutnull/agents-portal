// The elements by their key, each list in the order the elements come.
export function groupBy<Element, Key>(
	elements: readonly Element[],
	keyOf: (element: Element) => Key,
): Map<Key, Element[]> {
	const groups = new Map<Key, Element[]>();
	for (const element of elements) {
		const key = keyOf(element);
		const group = groups.get(key) ?? [];
		group.push(element);
		groups.set(key, group);
	}
	return groups;
}
