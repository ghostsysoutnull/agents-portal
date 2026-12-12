import {
	entryOf,
	findNotNull,
	type JsonSchema,
	leastWholeNumberOf,
	MOST_WHOLE_NUMBER,
} from "./json-schema-reading.ts";

// What fits a field, in words, and the values of a choice.
export type Fits = {
	readonly fits: string;
	readonly values?: readonly unknown[];
};

// For a shape that has no words of its own.
export const NO_WORDS = "value";

export const TIME_FITS = "time, such as 2026-12-12T15:05:11Z";

export const TIME_FORMAT = "date-time";

const WORDS_OF_TYPE: Readonly<Record<string, (json: JsonSchema) => Fits>> = {
	string: (json) => ({ fits: textWordsOf(json) }),
	integer: (json) => ({ fits: wholeNumberWordsOf(json) }),
	number: (json) => ({ fits: numberWordsOf(json) }),
	boolean: () => ({ fits: "true or false" }),
	array: listFitsOf,
	object: () => ({ fits: "object" }),
};

// What fits a field, read from its JSON Schema.
export function fitsOf(json: JsonSchema): Fits {
	const notNull = findNotNull(json);
	if (notNull !== undefined) {
		const fitsOfNotNull = fitsOf(notNull);
		return { ...fitsOfNotNull, fits: `${fitsOfNotNull.fits}, or null` };
	}
	if (json.enum !== undefined) {
		return { fits: "one of", values: json.enum };
	}
	if (json.const !== undefined) {
		return { fits: "only", values: [json.const] };
	}
	const wordsOfType = WORDS_OF_TYPE[String(json.type)];
	return wordsOfType === undefined ? { fits: NO_WORDS } : wordsOfType(json);
}

// A pattern is said by the words of its check, as a rule. Any other limit or
// format has no words.
function textWordsOf({ format, minLength, maxLength }: JsonSchema): string {
	if (format === TIME_FORMAT) {
		return TIME_FITS;
	}
	if (format !== undefined || maxLength !== undefined) {
		return NO_WORDS;
	}
	if (minLength === undefined) {
		return "text";
	}
	return minLength === 1 ? "text, not empty" : NO_WORDS;
}

function wholeNumberWordsOf(json: JsonSchema): string {
	const least = leastWholeNumberOf(json);
	if (json.maximum !== undefined && json.maximum !== MOST_WHOLE_NUMBER) {
		return NO_WORDS;
	}
	return least === undefined ? "number" : `whole number from ${least}`;
}

function numberWordsOf({
	minimum,
	exclusiveMinimum,
	maximum,
}: JsonSchema): string {
	if (exclusiveMinimum !== undefined || maximum !== undefined) {
		return NO_WORDS;
	}
	return minimum === undefined ? "number" : `number from ${minimum}`;
}

// Such as "list, each: text, 1 at least, 200 at most".
function listFitsOf(json: JsonSchema): Fits {
	const fitsOfEntry = fitsOf(entryOf(json));
	const least =
		json.minItems === undefined ? "" : `, ${json.minItems} at least`;
	const most = json.maxItems === undefined ? "" : `, ${json.maxItems} at most`;
	return {
		...fitsOfEntry,
		fits: `list, each: ${fitsOfEntry.fits}${least}${most}`,
	};
}
