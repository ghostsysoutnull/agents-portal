// Of the values an edit names, those that are not exactly the ones it edits,
// in the order of the fields.
export function valuesThatDiffer<Values extends object>(
	fields: readonly (keyof Values & string)[],
	current: Values,
	named: Partial<Values>,
): Partial<Values> {
	const differing = fields.filter(
		(field) => named[field] !== undefined && named[field] !== current[field],
	);
	return Object.fromEntries(
		differing.map((field) => [field, named[field]]),
	) as Partial<Values>;
}
