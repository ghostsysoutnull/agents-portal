import { TIME_FORMAT } from "./fits-words.ts";
import {
	entryOf,
	findNotNull,
	type JsonSchema,
	leastWholeNumberOf,
	propertiesOf,
} from "./json-schema-reading.ts";

const MADE_TEXT = "text";

const MADE_TIME = "2026-01-01T00:00:00Z";

const MADE_VALUE_OF_TYPE: Readonly<
	Record<string, (json: JsonSchema) => unknown>
> = {
	string: ({ format }) => (format === TIME_FORMAT ? MADE_TIME : MADE_TEXT),
	integer: (json) => leastWholeNumberOf(json) ?? 0,
	number: ({ minimum }) => minimum ?? 0,
	boolean: () => true,
	array: (json) => [madeSampleOf(entryOf(json))],
	object: (json) =>
		Object.fromEntries(
			propertiesOf(json).map(([name, field]) => [name, madeSampleOf(field)]),
		),
};

// A value that fits a schema, made from its JSON Schema: the schema's own
// example when it has one, otherwise a made value of its kind, with every
// field of an object. Null is never made, and of several shapes the first
// is.
export function madeSampleOf(json: JsonSchema): unknown {
	const [example] = json.examples ?? [];
	if (example !== undefined) {
		return example;
	}
	const [firstShape] = json.oneOf ?? json.anyOf ?? [];
	const notNull = findNotNull(json) ?? firstShape;
	if (notNull !== undefined) {
		return madeSampleOf(notNull);
	}
	if (json.enum !== undefined) {
		return json.enum[0];
	}
	if (json.const !== undefined) {
		return json.const;
	}
	return MADE_VALUE_OF_TYPE[String(json.type)]?.(json);
}
