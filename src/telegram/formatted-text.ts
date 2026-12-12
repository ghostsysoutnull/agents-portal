import { CUT_MARK, cutAfter } from "./utf16-cut.ts";

// The styles of a text that Telegram takes as entities.
export type EntityType =
	| "bold"
	| "italic"
	| "code"
	| "pre"
	| "blockquote"
	| "expandable_blockquote";

// A style over a part of a text. Both numbers are in UTF-16 units, which is
// how a JavaScript string counts, and how Telegram does.
export type TextEntity = {
	readonly type: EntityType;
	readonly offset: number;
	readonly length: number;
};

// A text, sent as it is, and the styles over it. Nothing in the text is
// escaped.
export type FormattedText = {
	readonly text: string;
	readonly entities: readonly TextEntity[];
};

export function plain(text: string): FormattedText {
	return { text, entities: [] };
}

// The whole text in one style. A text of nothing has no style.
export function styled(type: EntityType, text: string): FormattedText {
	const entities =
		text === "" ? [] : [{ type, offset: 0, length: text.length }];
	return { text, entities };
}

// The same text with one more style over the part that starts at the offset.
export function withStyleOver(
	formatted: FormattedText,
	{ type, offset, length }: TextEntity,
): FormattedText {
	return {
		...formatted,
		// In the order of their offsets, as Telegram reads them.
		entities: [...formatted.entities, { type, offset, length }].toSorted(
			(one, other) => one.offset - other.offset,
		),
	};
}

// The parts one after the other, with the separator between them. Each
// part's styles move to where its text now stands.
export function joined(
	parts: readonly FormattedText[],
	separator: string,
): FormattedText {
	let text = "";
	const entities: TextEntity[] = [];
	parts.forEach((part, index) => {
		text += index === 0 ? "" : separator;
		entities.push(
			...part.entities.map((entity) => ({
				...entity,
				offset: entity.offset + text.length,
			})),
		);
		text += part.text;
	});
	return { text, entities };
}

// A text longer than so many UTF-16 units is cut as cutAfter cuts it. A style
// is kept up to the cut, and not over the mark. One that starts past the cut
// is dropped, so that none runs past the text's end.
export function cutFormatted(
	formatted: FormattedText,
	longest: number,
): FormattedText {
	const text = cutAfter(formatted.text, longest);
	const keptLength =
		text === formatted.text ? text.length : text.length - CUT_MARK.length;
	const entities = formatted.entities
		.map((entity) => ({
			...entity,
			length: Math.min(entity.length, keptLength - entity.offset),
		}))
		.filter((entity) => entity.length > 0);
	return { text, entities };
}
