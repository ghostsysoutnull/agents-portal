import type { MiddlewareHandler } from "hono";
import { HostNotAllowedError } from "./host-not-allowed-error.ts";
import { NotJsonError } from "./not-json-error.ts";

// Together these keep a web page open in the human's browser from calling the
// portal: a page on another host is refused, and a page cannot send JSON to
// another host without the browser asking the portal first.

// The Node server builds the request's URL from its Host header, so the URL's
// host is the host the caller asked for.
export function requireOwnHost(
	allowedHosts: readonly string[],
): MiddlewareHandler {
	return async (context, next) => {
		const { host } = new URL(context.req.url);
		if (!allowedHosts.includes(host)) {
			throw new HostNotAllowedError(host, allowedHosts);
		}
		await next();
	};
}

export const requireJsonOnWrites: MiddlewareHandler = async (context, next) => {
	if (
		context.req.method === "POST" &&
		!isJson(context.req.header("content-type"))
	) {
		throw new NotJsonError();
	}
	await next();
};

function isJson(contentType: string | undefined): boolean {
	const mediaType = contentType?.split(";")[0]?.trim().toLowerCase();
	return mediaType === "application/json";
}
