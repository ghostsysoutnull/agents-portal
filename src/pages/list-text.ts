// Such as "a", "a and b", or "a, b and c".
export function listText(parts: readonly string[]): string {
	const allButLast = parts.slice(0, -1);
	const last = parts.at(-1) ?? "";
	return allButLast.length === 0
		? last
		: `${allButLast.join(", ")} and ${last}`;
}
