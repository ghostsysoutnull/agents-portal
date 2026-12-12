import type { z } from "zod";

// A schema as z.toJSONSchema gives it.
export type JsonSchema = z.core.JSONSchema.JSONSchema;

// A part of a schema, which JSON Schema allows to be true or false for any
// value or none. z.toJSONSchema gives no such part for what comes in.
type JsonSchemaPart = z.core.JSONSchema._JSONSchema;

// The schema a field may also leave null, as z.toJSONSchema writes a
// nullable one: any of it and null.
export function findNotNull(json: JsonSchema): JsonSchema | undefined {
	const others = json.anyOf?.filter(({ type }) => type !== "null");
	return others?.length === 1 && json.anyOf?.length === 2
		? others[0]
		: undefined;
}

export function entryOf(json: JsonSchema): JsonSchema {
	return asSchema(Array.isArray(json.items) ? json.items[0] : json.items);
}

export function propertiesOf(
	json: JsonSchema,
): readonly (readonly [string, JsonSchema])[] {
	return Object.entries(json.properties ?? {}).map(([name, part]) => [
		name,
		asSchema(part),
	]);
}

// A part that is true or left out allows any value, and false none: both are
// read as a schema with nothing in it.
function asSchema(part: JsonSchemaPart | undefined): JsonSchema {
	return typeof part === "object" ? part : {};
}

// The bounds z.int() gives every whole number in its JSON Schema, which no
// one needs to be told.
export const MOST_WHOLE_NUMBER = Number.MAX_SAFE_INTEGER;
const LEAST_WHOLE_NUMBER = Number.MIN_SAFE_INTEGER;

// The least whole number that fits, such as 1 for one above 0.
export function leastWholeNumberOf(json: JsonSchema): number | undefined {
	const { minimum, exclusiveMinimum } = json;
	if (minimum !== undefined) {
		return minimum === LEAST_WHOLE_NUMBER ? undefined : minimum;
	}
	return typeof exclusiveMinimum === "number"
		? exclusiveMinimum + 1
		: undefined;
}
