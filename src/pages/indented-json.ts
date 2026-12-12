const JSON_INDENT = 2;

// A value as JSON with an indent of two spaces, as a sample and an answer
// are shown.
export function indentedJsonOf(value: unknown): string {
	return JSON.stringify(value, null, JSON_INDENT);
}
