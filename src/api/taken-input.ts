import type { z } from "zod";
import type { Fits } from "./fits-words.ts";
import { InputSchema } from "./input-schema.ts";
import type { NamedInput } from "./named-input.ts";

// A row of the table of what an address takes: a field, or a field inside
// one, named by its path, such as itemsDone[].item.
export type FieldRow = Fits & {
	readonly name: string;
	readonly needed: boolean;
	// The words of the field's own checks, joined with "; ".
	readonly rule?: string;
};

// A query or a body, as GET /addresses answers what an address takes.
export type TakenPart = {
	readonly fields: readonly FieldRow[];
	// The words of the checks that hold across fields.
	readonly rules: readonly string[];
};

export type Takes = {
	readonly query?: TakenPart;
	readonly body?: TakenPart;
};

// A query as it stands in an address: each value a text.
export type QuerySample = Readonly<Record<string, string>>;

// A query and a body that an address takes, each there only when it takes it.
export type InputSample = {
	readonly query?: QuerySample;
	readonly body?: unknown;
};

const RULE_JOINER = "; ";

// What an address takes, from the schemas its route names.
export function takesOf({ query, body }: NamedInput): Takes {
	return {
		...(query === undefined ? {} : { query: partOf(InputSchema.of(query)) }),
		...(body === undefined ? {} : { body: partOf(InputSchema.of(body)) }),
	};
}

// A query and a body made to fit the schemas a route names.
export function inputSampleOf({ query, body }: NamedInput): InputSample {
	return {
		...(query === undefined ? {} : { query: querySampleOf(query) }),
		...(body === undefined ? {} : { body: InputSchema.of(body).sample() }),
	};
}

// In a query every value is a text, as it stands in an address.
function querySampleOf(query: z.ZodType): QuerySample {
	const made = InputSchema.of(query).sample() ?? {};
	const sample = Object.entries(made).map(([name, value]) => [
		name,
		String(value),
	]);
	return Object.fromEntries(sample);
}

function partOf(schema: InputSchema): TakenPart {
	const shapes = schema.shapes();
	if (shapes.length === 1) {
		return { fields: rowsOf(schema, ""), rules: schema.checkWords() };
	}
	return partOfShapes(schema, shapes);
}

function rowsOf(schema: InputSchema, prefix: string): readonly FieldRow[] {
	return schema.fields().flatMap(({ name, schema: field, isNeeded }) => {
		const path = `${prefix}${name}`;
		const held = field.findHeldObject();
		const heldRows =
			held === undefined ? [] : rowsOf(held.schema, `${path}${held.joiner}`);
		return [rowOf(path, field, isNeeded), ...heldRows];
	});
}

function rowOf(name: string, field: InputSchema, needed: boolean): FieldRow {
	const words = field.checkWords();
	return {
		name,
		...field.fits(),
		needed,
		...(words.length === 0 ? {} : { rule: words.join(RULE_JOINER) }),
	};
}

// A body of several shapes, told apart by the field the union names: each
// field of any shape once, in the order the shapes have them.
function partOfShapes(
	schema: InputSchema,
	shapes: readonly InputSchema[],
): TakenPart {
	const rowsOfShapes = shapes.map((shape) => rowsOf(shape, ""));
	const sameFields = firstRowsOf(rowsOfShapes.flat()).map((first) => ({
		first,
		inEachShape: rowsOfShapes.map((rows) =>
			rows.find(({ name }) => name === first.name),
		),
	}));
	const toldApartBy = schema.findToldApartBy();
	return {
		fields: sameFields.map((field) =>
			field.first.name === toldApartBy ? toldApartRow(field) : mergedRow(field),
		),
		rules: [
			...(toldApartBy === undefined
				? []
				: [`which fields are needed depends on ${toldApartBy}`]),
			...schema.checkWords(),
		],
	};
}

// The first row of each name.
function firstRowsOf(rows: readonly FieldRow[]): readonly FieldRow[] {
	return rows.filter(
		(row, index) => rows.findIndex(({ name }) => name === row.name) === index,
	);
}

// The same field in each shape, or none where a shape has no such field.
type SameField = {
	readonly first: FieldRow;
	readonly inEachShape: readonly (FieldRow | undefined)[];
};

// A field that not every shape needs is not needed. A field with the same
// one value in every shape stays only that value.
function mergedRow({ first, inEachShape }: SameField): FieldRow {
	return { ...first, needed: isNeededInEach(inEachShape) };
}

// The field that tells the shapes apart is one of every shape's value.
function toldApartRow({ first, inEachShape }: SameField): FieldRow {
	const values = inEachShape.flatMap((row) => row?.values ?? []);
	return {
		...first,
		fits: "one of",
		values,
		needed: isNeededInEach(inEachShape),
	};
}

function isNeededInEach(inEachShape: SameField["inEachShape"]): boolean {
	return inEachShape.every((row) => row?.needed === true);
}
