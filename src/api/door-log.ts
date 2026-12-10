import type { Context, MiddlewareHandler } from "hono";
import { type Logger, stackOf } from "../logging/logger.ts";
import type { Stopwatch } from "../logging/stopwatch.ts";
import type { PortalEnv } from "./portal-env.ts";

const FAULT = 500;

// Logs at the door what a caller did: a write, a refusal or a fault. A read
// that is answered is not logged, and nor is a call of the MCP tools or of the
// telemetry intake that is answered: they log lines of their own. Nor is a
// write that says it recorded nothing.
export function logAtTheDoor(logger: Logger): MiddlewareHandler<PortalEnv> {
	return async (context, next) => {
		const stopwatch = logger.startStopwatch();
		await logFaultOf(context, next, logger);
		if (!context.res.ok) {
			logger.log(await refusalLine(context));
		} else if (isWrite(context) && !context.get("isNothingRecorded")) {
			logger.log(writeLine(context, stopwatch));
		}
	};
}

// The fault is thrown on, so that the caller is answered as before.
async function logFaultOf(
	context: Context<PortalEnv>,
	next: () => Promise<void>,
	logger: Logger,
): Promise<void> {
	try {
		await next();
	} catch (error) {
		logger.log(`${callOf(context)} ${FAULT} ${stackOf(error)}`);
		throw error;
	}
}

async function refusalLine(context: Context<PortalEnv>): Promise<string> {
	const { status } = context.res;
	const refusal = await findRefusal(context.res);
	const line = `${callOf(context)} ${status}`;
	return refusal === undefined ? line : `${line} ${refusal}`;
}

// The REST API and the door refuse in JSON with a line of their own. A page,
// or the MCP transport, refuses in a shape of its own.
async function findRefusal(response: Response): Promise<string | undefined> {
	const contentType = response.headers.get("content-type") ?? "";
	if (!contentType.startsWith("application/json")) {
		return undefined;
	}
	const { refusal } = await response.clone().json();
	return typeof refusal === "string" ? refusal : undefined;
}

function isWrite(context: Context<PortalEnv>): boolean {
	return context.req.method === "POST" && context.req.path.startsWith("/api/");
}

function writeLine(context: Context<PortalEnv>, stopwatch: Stopwatch): string {
	const session = context.get("session");
	const named = session === undefined ? "" : ` session ${session}`;
	return `${callOf(context)} ${context.res.status}${named}, ${stopwatch.elapsed()}`;
}

function callOf(context: Context<PortalEnv>): string {
	return `${context.req.method} ${context.req.path}`;
}
