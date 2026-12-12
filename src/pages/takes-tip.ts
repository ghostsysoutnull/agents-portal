import type {
	AddressAnswer,
	TakenPartAnswer,
	TakesAnswer,
} from "./addresses-answer.ts";
import { countText } from "./tokens-figure.ts";

// The tip on the line of an address with a fold, such as "Takes nothing.
// Click for what it takes and answers."
export function foldTipOf({ takes, answer }: AddressAnswer): string {
	const taken = takes === undefined ? "Takes nothing" : takesTipOf(takes);
	const shown = answer === undefined ? "it takes" : "it takes and answers";
	return `${taken}. Click for what ${shown}.`;
}

// What an address takes, in one line for the tip of its row, such as "Takes
// a body of 8 fields, 3 needed". The counts are of the rows of the table.
export function takesTipOf({ query, body }: TakesAnswer): string {
	const parts = [
		...(query === undefined ? [] : [queryWords(query)]),
		...(body === undefined ? [] : [bodyWords(body)]),
	];
	return `Takes ${parts.join(" and ")}`;
}

// Such as "3 queries, none needed".
function queryWords({ fields }: TakenPartAnswer): string {
	const queries = fields.length === 1 ? "query" : "queries";
	return `${countText(fields.length)} ${queries}, ${neededWords(fields)}`;
}

// Such as "a body of 1 field, none needed", or "an empty body".
function bodyWords({ fields }: TakenPartAnswer): string {
	if (fields.length === 0) {
		return "an empty body";
	}
	const named = fields.length === 1 ? "field" : "fields";
	return `a body of ${countText(fields.length)} ${named}, ${neededWords(fields)}`;
}

function neededWords(fields: TakenPartAnswer["fields"]): string {
	const neededCount = fields.filter(({ needed }) => needed).length;
	return neededCount === 0 ? "none needed" : `${countText(neededCount)} needed`;
}
