// By the codes of the characters, as `<` orders two strings, with no text
// before any text.
export function compareText(one?: string, other?: string): number {
	if (one === other) {
		return 0;
	}
	if (one === undefined || (other !== undefined && one < other)) {
		return -1;
	}
	return 1;
}
