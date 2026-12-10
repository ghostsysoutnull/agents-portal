import type { Context, Hono } from "hono";
import type {
	AddressLine,
	AddressLines,
	GroupLines,
	PageLine,
} from "./address-lines.ts";
import { answer } from "./came-back.ts";
import {
	addressOf,
	type ListedRoute,
	ListedRoutes,
	type Route,
} from "./listed-routes.ts";
import type { PortalEnv } from "./portal-env.ts";

// The whole app's table of routes, pages included, read at the moment of the
// answer: the app is put together after the API.
export type RoutesOfApp = () => readonly Route[];

type AddressesSetup = {
	readonly clock: { now(): Temporal.Instant };
	readonly lines: AddressLines;
	readonly routesOfApp: RoutesOfApp;
};

const PAGE_METHOD = "GET";

// Every address the portal answers at, each with its line, in the order of
// the table of lines; a route with no line is listed apart, and a line with
// no route is left out.
export class AddressesAddress {
	readonly #clock: AddressesSetup["clock"];
	readonly #lines: AddressLines;
	readonly #routesOfApp: RoutesOfApp;

	constructor({ clock, lines, routesOfApp }: AddressesSetup) {
		this.#clock = clock;
		this.#lines = lines;
		this.#routesOfApp = routesOfApp;
	}

	addTo(api: Hono<PortalEnv>): void {
		api.get("/addresses", (context) => this.#get(context));
	}

	#get(context: Context<PortalEnv>): Response {
		const routes = new ListedRoutes(this.#routesOfApp());
		const { pages, api, others } = this.#lines;
		return answer(context, {
			asOf: this.#clock.now(),
			pages: pages.filter((line) => routes.has(pageRoute(line))).map(pageOf),
			api: api
				.map((group) => groupOf(group, routes))
				.filter(({ addresses }) => addresses.length > 0),
			others: addressesOf(others, routes),
			noLine: routes.notIn(this.#namedRoutes()).map(noLineOf),
		});
	}

	#namedRoutes(): readonly ListedRoute[] {
		const { pages, api, others } = this.#lines;
		return [
			...pages.map(pageRoute),
			...api.flatMap(({ lines }) => lines),
			...others,
		];
	}
}

function pageRoute({ path }: PageLine): ListedRoute {
	return { method: PAGE_METHOD, path };
}

function pageOf({ path, name, what }: PageLine) {
	return { name, address: addressOf(path), what };
}

function groupOf({ group, lines }: GroupLines, routes: ListedRoutes) {
	return { group, addresses: addressesOf(lines, routes) };
}

function addressesOf(lines: readonly AddressLine[], routes: ListedRoutes) {
	return lines.filter((line) => routes.has(line)).map(addressLineOf);
}

// A needsQuery left out is left out of the JSON too.
function addressLineOf({ method, path, what, needsQuery }: AddressLine) {
	return { method, address: addressOf(path), what, needsQuery };
}

function noLineOf({ method, path }: ListedRoute) {
	return { method, address: addressOf(path) };
}
