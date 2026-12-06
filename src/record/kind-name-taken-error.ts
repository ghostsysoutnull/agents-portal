export class KindNameTakenError extends Error {
	// The name as the older kind was given it.
	constructor(kind: number, name: string) {
		super(
			`Kind ${kind} is named "${name}" already: sort the findings under it, or choose another name.`,
		);
	}
}
