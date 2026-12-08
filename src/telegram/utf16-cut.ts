export const CUT_MARK = "…";

const FIRST_HALVES = { from: 0xd800, to: 0xdbff };
const SECOND_HALVES = { from: 0xdc00, to: 0xdfff };

// A text longer than so many characters is cut to that many and followed by
// "…". The characters are UTF-16 units, as Telegram counts them, and a cut
// that would split a pair keeps one fewer.
export function cutAfter(text: string, longest: number): string {
	if (text.length <= longest) {
		return text;
	}
	const splitsPair =
		isIn(text.charCodeAt(longest - 1), FIRST_HALVES) &&
		isIn(text.charCodeAt(longest), SECOND_HALVES);
	return `${text.slice(0, splitsPair ? longest - 1 : longest)}${CUT_MARK}`;
}

function isIn(
	unit: number,
	{ from, to }: { readonly from: number; readonly to: number },
): boolean {
	return unit >= from && unit <= to;
}
