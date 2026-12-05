import type { Context } from "hono";
import type { z } from "zod";
import { InvalidInputError } from "./invalid-input-error.ts";

// Input is checked here, once: past this point its types are trusted.
export function parseInput<Schema extends z.ZodType>(
	schema: Schema,
	input: unknown,
): z.output<Schema> {
	const parsed = schema.safeParse(input);
	if (parsed.success) {
		return parsed.data;
	}
	const [issue] = parsed.error.issues;
	const field = issue?.path.join(".") || "the input";
	throw new InvalidInputError(field, issue?.message ?? "it is not valid");
}

export async function readBody<Schema extends z.ZodType>(
	context: Context,
	schema: Schema,
): Promise<z.output<Schema>> {
	return parseInput(schema, await readJson(context));
}

export function readQuery<Schema extends z.ZodType>(
	context: Context,
	schema: Schema,
): z.output<Schema> {
	return parseInput(schema, context.req.query());
}

async function readJson(context: Context): Promise<unknown> {
	try {
		return await context.req.json();
	} catch {
		throw new InvalidInputError("the body", "it is not valid JSON");
	}
}
