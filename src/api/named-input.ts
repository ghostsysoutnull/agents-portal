import type { MiddlewareHandler } from "hono";
import type { z } from "zod";
import type { PortalEnv } from "./portal-env.ts";

// The schemas an address checks its query and its body with.
export type NamedInput = {
	readonly query?: z.ZodType;
	readonly body?: z.ZodType;
};

// A step before an address's code, which names what the address checks. It
// keeps what it names, so that the table of routes shows it.
export type NamingStep = MiddlewareHandler<PortalEnv> & {
	readonly named: NamedInput;
};

// Put at the route, before the address's code: readQuery and readBody refuse
// a schema that it does not name.
export function takes(named: NamedInput): NamingStep {
	const step: MiddlewareHandler<PortalEnv> = async (context, next) => {
		context.set("namedInput", named);
		await next();
	};
	return Object.assign(step, { named });
}

// What a handler of the table of routes names, when it is a naming step.
export function findNamedInput(handler: unknown): NamedInput | undefined {
	return isNamingStep(handler) ? handler.named : undefined;
}

function isNamingStep(handler: unknown): handler is NamingStep {
	return typeof handler === "function" && "named" in handler;
}
