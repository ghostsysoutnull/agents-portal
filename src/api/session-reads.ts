import type { MiddlewareHandler } from "hono";
import { z } from "zod";
import type { SignsOfLife } from "../record/signs-of-life.ts";
import { recordSignOfLife } from "./came-back.ts";
import { sessionNumberText } from "./fields.ts";
import { parseInput } from "./input.ts";
import type { PortalEnv } from "./portal-env.ts";

const SessionQuery = z.object({ session: sessionNumberText.optional() });

// A read in a project may name its session as `?session=`, and is then a sign
// of life of that session. Every read in a project may, so no address names
// this query, and it is checked here without readQuery.
export function recordSignOfLifeOnReads(
	signsOfLife: SignsOfLife,
): MiddlewareHandler<PortalEnv, "/projects/:project/*"> {
	return async (context, next) => {
		if (context.req.method === "GET") {
			const { session } = parseInput(SessionQuery, context.req.query());
			if (session !== undefined) {
				const project = context.req.param("project");
				recordSignOfLife(context, signsOfLife, { project, session });
			}
		}
		await next();
	};
}
