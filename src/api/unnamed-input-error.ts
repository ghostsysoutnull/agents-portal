import type { NamedInput } from "./named-input.ts";

// A fault of the portal's code, not of the call: it is answered with 500.
export class UnnamedInputError extends Error {
	constructor(address: string, part: keyof NamedInput) {
		super(
			`The address ${address} checks a ${part} its route does not name: name the schema with takes() before the address's code.`,
		);
	}
}
