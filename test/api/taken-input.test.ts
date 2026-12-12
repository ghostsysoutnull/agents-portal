import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import {
	inputSampleOf,
	type TakenPart,
	takesOf,
} from "../../src/api/taken-input.ts";

function bodyOf(schema: z.ZodType): TakenPart {
	const { body } = takesOf({ body: schema });
	assert.ok(body);
	return body;
}

function queryOf(schema: z.ZodType): TakenPart {
	const { query } = takesOf({ query: schema });
	assert.ok(query);
	return query;
}

function bodySampleOf(schema: z.ZodType): unknown {
	return inputSampleOf({ body: schema }).body;
}

// What fits the one field of a body of one field.
function fitsOfField(field: z.ZodType): string | undefined {
	return bodyOf(z.object({ field })).fields[0]?.fits;
}

test("a text, and one of one character at least, are said in words", () => {
	assert.equal(fitsOfField(z.string()), "text");
	assert.equal(fitsOfField(z.string().min(1)), "text, not empty");
});

test("a choice of several values is one of them, with the values", () => {
	const [field] = bodyOf(
		z.object({ kind: z.enum(["feature", "defect"]) }),
	).fields;

	assert.deepEqual(field, {
		name: "kind",
		fits: "one of",
		values: ["feature", "defect"],
		needed: true,
	});
});

test("one value is only that value", () => {
	const [field] = bodyOf(z.object({ where: z.literal("page") })).fields;

	assert.equal(field?.fits, "only");
	assert.deepEqual(field?.values, ["page"]);
});

test("whole numbers above 0 and of 0 or more are said from their least, and the most of a whole number is not said", () => {
	assert.equal(fitsOfField(z.int().positive()), "whole number from 1");
	assert.equal(fitsOfField(z.int().nonnegative()), "whole number from 0");
	assert.equal(fitsOfField(z.int()), "number");
	assert.deepEqual(bodySampleOf(z.object({ count: z.int() })), { count: 0 });
});

test("any other number is a number, and one with a least is from its least", () => {
	assert.equal(fitsOfField(z.number()), "number");
	assert.equal(fitsOfField(z.number().min(0)), "number from 0");
});

test("true or false, a moment, and a thing with fields of its own are said in words", () => {
	assert.equal(fitsOfField(z.boolean()), "true or false");
	assert.equal(
		fitsOfField(z.iso.datetime({ offset: true })),
		"time, such as 2026-12-12T15:05:11Z",
	);
	assert.equal(fitsOfField(z.object({ name: z.string() })), "object");
});

test("a list says what fits each entry, and its least and its most", () => {
	assert.equal(fitsOfField(z.array(z.string())), "list, each: text");
	assert.equal(
		fitsOfField(z.array(z.int().positive()).min(1).max(200)),
		"list, each: whole number from 1, 1 at least, 200 at most",
	);
});

test("a field that may also be null says so after what fits", () => {
	assert.equal(
		fitsOfField(z.int().positive().nullable().optional()),
		"whole number from 1, or null",
	);
});

test("a transform is read on what comes in", () => {
	const [field] = queryOf(
		z.object({ days: z.enum(["7", "30"]).transform(Number).optional() }),
	).fields;

	assert.deepEqual(field, {
		name: "days",
		fits: "one of",
		values: ["7", "30"],
		needed: false,
	});
});

test("a shape with no words in the table has the word value", () => {
	assert.equal(fitsOfField(z.number().max(5)), "value");
	assert.equal(fitsOfField(z.string().min(2)), "value");
	assert.equal(fitsOfField(z.bigint()), "value");
});

test("a field is needed when the schema refuses to do without it", () => {
	const { fields } = bodyOf(
		z.object({ title: z.string(), slice: z.int().optional() }),
	);

	assert.deepEqual(
		fields.map(({ name, needed }) => [name, needed]),
		[
			["title", true],
			["slice", false],
		],
	);
});

test("a field inside a list of objects or an object is a row of its own after what holds it, named by its path", () => {
	const { fields } = bodyOf(
		z.object({
			itemsDone: z.array(
				z.object({ item: z.string(), cause: z.string().optional() }),
			),
			state: z.object({ branch: z.string() }).optional(),
		}),
	);

	assert.deepEqual(
		fields.map(({ name, needed }) => [name, needed]),
		[
			["itemsDone", true],
			["itemsDone[].item", true],
			["itemsDone[].cause", false],
			["state", false],
			["state.branch", true],
		],
	);
});

test("the words of a field's own checks are its rule, joined with a semicolon", () => {
	const folder = z
		.string()
		.regex(/^\//, "a folder starts with /")
		.regex(/^[^\0]*$/, "a folder has no NUL character");

	const [field] = bodyOf(z.object({ folder: folder.optional() })).fields;

	assert.equal(
		field?.rule,
		"a folder starts with /; a folder has no NUL character",
	);
});

test("a check with no words of its own gives no rule", () => {
	const [field] = bodyOf(z.object({ title: z.string().min(1) })).fields;

	assert.equal("rule" in (field ?? {}), false);
});

test("a nested field's rule is read from its own checks, and a list's from its own and its entries'", () => {
	const commitId = z.string().regex(/^[0-9a-f]{40}$/, "a commit's id");
	const { fields } = bodyOf(
		z.object({
			commits: z
				.array(z.object({ id: commitId, parents: z.array(commitId) }))
				.refine(() => true, "a commit is in commits once"),
		}),
	);

	assert.deepEqual(
		fields.map(({ name, rule }) => [name, rule]),
		[
			["commits", "a commit is in commits once"],
			["commits[].id", "a commit's id"],
			["commits[].parents", "a commit's id"],
		],
	);
});

test("the rules across fields are the words of the object's checks, in the code's order", () => {
	const { rules } = bodyOf(
		z
			.object({ claim: z.boolean().optional() })
			.refine(() => true, { message: "first", path: ["claim"] })
			.refine(() => true, "second"),
	);

	assert.deepEqual(rules, ["first", "second"]);
});

test("a part with no rule across fields has an empty list of rules", () => {
	assert.deepEqual(bodyOf(z.object({ text: z.string() })).rules, []);
});

test("a body with no field has no fields and the sample {}", () => {
	assert.deepEqual(bodyOf(z.object({})), { fields: [], rules: [] });
	assert.deepEqual(bodySampleOf(z.object({})), {});
});

test("the sample has every field, each with a made value of its kind, and never null", () => {
	const sample = bodySampleOf(
		z.object({
			title: z.string(),
			session: z.int().positive().optional(),
			bytes: z.int().nonnegative(),
			share: z.number().min(0),
			claim: z.boolean(),
			kind: z.enum(["feature", "defect"]),
			where: z.literal("page"),
			slice: z.int().positive().nullable(),
			at: z.iso.datetime({ offset: true }),
			items: z.array(z.object({ item: z.string() })),
		}),
	);

	assert.deepEqual(sample, {
		title: "text",
		session: 1,
		bytes: 0,
		share: 0,
		claim: true,
		kind: "feature",
		where: "page",
		slice: 1,
		at: "2026-01-01T00:00:00Z",
		items: [{ item: "text" }],
	});
});

test("a schema's example takes the place of the made value, for a field and for a whole body", () => {
	const commitId = z
		.string()
		.regex(/^[0-9a-f]{40}$/)
		.meta({ examples: ["a".repeat(40)] });
	const placing = z
		.object({ slice: z.int().optional(), commit: commitId })
		.meta({ examples: [{ slice: 1 }] });

	assert.deepEqual(bodySampleOf(z.object({ commit: commitId })), {
		commit: "a".repeat(40),
	});
	assert.deepEqual(bodySampleOf(placing), { slice: 1 });
});

test("in a query's sample every value is a text, as it stands in an address", () => {
	const { query } = inputSampleOf({
		query: z.object({
			minutes: z.enum(["2", "5"]).optional(),
			from: z.iso.datetime({ offset: true }).optional(),
		}),
	});

	assert.deepEqual(query, {
		minutes: "2",
		from: "2026-01-01T00:00:00Z",
	});
});

test("a body of several shapes lists each field once, the field that tells them apart with every value, and its sample is the first shape", () => {
	const report = z.discriminatedUnion("what", [
		z.strictObject({
			what: z.literal("made"),
			name: z.string(),
			head: z.string(),
		}),
		z
			.strictObject({ what: z.literal("removed"), name: z.string() })
			.transform((removed) => removed),
	]);

	const body = bodyOf(report);

	assert.deepEqual(body.fields, [
		{
			name: "what",
			fits: "one of",
			values: ["made", "removed"],
			needed: true,
		},
		{ name: "name", fits: "text", needed: true },
		{ name: "head", fits: "text", needed: false },
	]);
	assert.deepEqual(body.rules, ["which fields are needed depends on what"]);
	assert.deepEqual(bodySampleOf(report), {
		what: "made",
		name: "text",
		head: "text",
	});
});

test("a query and a body are each their own part, and a schema not named is no part", () => {
	const query = z.object({ text: z.string() });
	const body = z.object({ session: z.int() });

	assert.deepEqual(Object.keys(takesOf({ query, body })), ["query", "body"]);
	assert.deepEqual(Object.keys(takesOf({ body })), ["body"]);
});

test("a check whose words are made from the issue it raises is left out, and the others' words stay", () => {
	const name = z
		.string()
		.regex(/a/, "a name has an a")
		.refine(() => true, { error: (issue) => `not ${String(issue.input)}` });

	const [field] = bodyOf(z.object({ name })).fields;

	assert.equal(field?.rule, "a name has an a");
});

test("a text with a most, or a format such as an email address or a uuid, has no words", () => {
	assert.equal(fitsOfField(z.string().max(100)), "value");
	assert.equal(fitsOfField(z.email()), "value");
	assert.equal(fitsOfField(z.uuid()), "value");
});

test("a text with a pattern stays text, its words its rule", () => {
	const [field] = bodyOf(
		z.object({ key: z.string().regex(/^[A-Z]+$/, "capital letters") }),
	).fields;

	assert.deepEqual(field, {
		name: "key",
		fits: "text",
		needed: true,
		rule: "capital letters",
	});
});

test("the field that tells the shapes apart is the one the union names, and another field of one value in every shape is only that value", () => {
	const report = z.discriminatedUnion("what", [
		z.object({ where: z.literal("page"), what: z.literal("made") }),
		z.object({ where: z.literal("page"), what: z.literal("removed") }),
	]);

	const body = bodyOf(report);

	assert.deepEqual(body.fields, [
		{ name: "where", fits: "only", values: ["page"], needed: true },
		{
			name: "what",
			fits: "one of",
			values: ["made", "removed"],
			needed: true,
		},
	]);
	assert.deepEqual(body.rules, ["which fields are needed depends on what"]);
});

test("a union of shapes that names no field to tell them apart lists their fields with no rule of it", () => {
	const either = z.union([
		z.object({ slice: z.int().positive() }),
		z.object({ epic: z.int().positive() }),
	]);

	const body = bodyOf(either);

	assert.deepEqual(body.fields, [
		{ name: "slice", fits: "whole number from 1", needed: false },
		{ name: "epic", fits: "whole number from 1", needed: false },
	]);
	assert.deepEqual(body.rules, []);
	assert.deepEqual(bodySampleOf(either), { slice: 1 });
});
