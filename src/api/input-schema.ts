import { z } from "zod";
import { type Checker, checkWordsOf, findWrapped } from "./check-words.ts";
import { type Fits, fitsOf } from "./fits-words.ts";
import {
	entryOf,
	findNotNull,
	type JsonSchema,
	propertiesOf,
} from "./json-schema-reading.ts";
import { madeSampleOf } from "./made-sample.ts";

// A field of a schema, and whether what holds it refuses to do without it.
export type InputField = {
	readonly name: string;
	readonly schema: InputSchema;
	readonly isNeeded: boolean;
};

// The object a field holds, directly, with its fields named such as
// state.branch, or as each entry of a list, such as itemsDone[].item.
export type HeldObject = {
	readonly schema: InputSchema;
	readonly joiner: "." | "[].";
};

// What an address takes, or a part of it, read two ways at once: as
// z.toJSONSchema gives it for what comes in, which has its kind, and as zod
// checks with it, which has the words of its checks.
export class InputSchema {
	readonly #json: JsonSchema;
	readonly #checker: Checker;

	constructor(json: JsonSchema, checker: Checker) {
		this.#json = json;
		this.#checker = checker;
	}

	// A schema that cannot be written in JSON Schema reads as one with nothing
	// in it, so that it has no words.
	static of(schema: z.ZodType): InputSchema {
		const json = z.toJSONSchema(schema, {
			io: "input",
			unrepresentable: "any",
		});
		return new InputSchema(json, schema);
	}

	fits(): Fits {
		return fitsOf(this.#json);
	}

	sample(): unknown {
		return madeSampleOf(this.#json);
	}

	checkWords(): readonly string[] {
		return checkWordsOf(this.#checker);
	}

	// Each shape of a schema of several, told apart by one field; a schema of
	// one shape is its own.
	shapes(): readonly InputSchema[] {
		const unwrapped = this.#unwrapped();
		if (!(unwrapped.#checker instanceof z.ZodUnion)) {
			return [this];
		}
		// A union told apart by one field is one of its shapes, any other any.
		const shapesInJson = unwrapped.#json.oneOf ?? unwrapped.#json.anyOf ?? [];
		return unwrapped.#checker.options.map(
			(checker, index) => new InputSchema(shapesInJson[index] ?? {}, checker),
		);
	}

	// The field a union of several shapes names as the one that tells them
	// apart.
	findToldApartBy(): string | undefined {
		const unwrapped = this.#unwrapped();
		return unwrapped.#checker instanceof z.ZodDiscriminatedUnion
			? unwrapped.#checker.def.discriminator
			: undefined;
	}

	fields(): readonly InputField[] {
		const unwrapped = this.#unwrapped();
		if (!(unwrapped.#checker instanceof z.ZodObject)) {
			return [];
		}
		const needed = new Set(unwrapped.#json.required ?? []);
		const properties = new Map(propertiesOf(unwrapped.#json));
		return Object.entries(unwrapped.#checker.shape).map(([name, checker]) => ({
			name,
			schema: new InputSchema(properties.get(name) ?? {}, checker),
			isNeeded: needed.has(name),
		}));
	}

	findHeldObject(): HeldObject | undefined {
		const unwrapped = this.#unwrapped();
		if (unwrapped.#isObject()) {
			return { schema: unwrapped, joiner: "." };
		}
		const entry = unwrapped.#findObjectEntry();
		return entry === undefined ? undefined : { schema: entry, joiner: "[]." };
	}

	#isObject(): boolean {
		return this.#checker instanceof z.ZodObject;
	}

	// The entry of a list, when it is an object.
	#findObjectEntry(): InputSchema | undefined {
		if (!(this.#checker instanceof z.ZodArray)) {
			return undefined;
		}
		const entry = new InputSchema(
			entryOf(this.#json),
			this.#checker.element,
		).#unwrapped();
		return entry.#isObject() ? entry : undefined;
	}

	// Through what only wraps the schema: JSON Schema writes a nullable one as
	// any of it and null, and the rest as the schema itself.
	#unwrapped(): InputSchema {
		const inner = findWrapped(this.#checker);
		if (inner === undefined) {
			return this;
		}
		const json = findNotNull(this.#json) ?? this.#json;
		return new InputSchema(json, inner).#unwrapped();
	}
}
