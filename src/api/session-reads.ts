import type { MiddlewareHandler } from "hono";
import { z } from "zod";
import type { SignsOfLife } from "../record/signs-of-life.ts";
import { recordSignOfLife } from "./came-back.ts";
import { sessionNumberText } from "./fields.ts";
import { readQuery } from "./input.ts";
import type { PortalEnv } from "./portal-env.ts";

const SessionQuery = z.object({ session: sessionNumberText.optional() });

// A read in a project may name its session as `?session=`, and is then a sign
// of life of that session.
export function recordSignOfLifeOnReads(
	signsOfLife: SignsOfLife,
): MiddlewareHandler<PortalEnv, "/projects/:project/*"> {
	return async (context, next) => {
		if (context.req.method === "GET") {
			const { session } = readQuery(context, SessionQuery);
			if (session !== undefined) {
				const project = context.req.param("project");
				recordSignOfLife(context, signsOfLife, { project, session });
			}
		}
		await next();
	};
}
