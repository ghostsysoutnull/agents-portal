import type { Context } from "hono";
import type { z } from "zod";
import { InvalidInputError } from "./invalid-input-error.ts";
import type { NamedInput } from "./named-input.ts";
import type { PortalEnv } from "./portal-env.ts";
import { UnnamedInputError } from "./unnamed-input-error.ts";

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

// The schema is checked to be the one the route names before the body is
// read, so that a body that is no JSON does not hide it.
export async function readBody<Schema extends z.ZodType>(
	context: Context<PortalEnv>,
	schema: Schema,
): Promise<z.output<Schema>> {
	requireNamed(context, "body", schema);
	return parseInput(schema, await readJson(context));
}

export function readQuery<Schema extends z.ZodType>(
	context: Context<PortalEnv>,
	schema: Schema,
): z.output<Schema> {
	requireNamed(context, "query", schema);
	return parseInput(schema, context.req.query());
}

// The very schema the route names: the two are compared as the same thing,
// not by their fields.
function requireNamed(
	context: Context<PortalEnv>,
	part: keyof NamedInput,
	schema: z.ZodType,
): void {
	if (context.get("namedInput")?.[part] !== schema) {
		const { method, routePath } = context.req;
		throw new UnnamedInputError(`${method} ${routePath}`, part);
	}
}

async function readJson(context: Context): Promise<unknown> {
	try {
		return await context.req.json();
	} catch {
		throw new InvalidInputError("the body", "it is not valid JSON");
	}
}
