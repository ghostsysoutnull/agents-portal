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
import { RouteTakes } from "./route-takes.ts";
import type { Takes } from "./taken-input.ts";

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
	#routeTakes: RouteTakes | undefined;

	constructor({ clock, lines, routesOfApp }: AddressesSetup) {
		this.#clock = clock;
		this.#lines = lines;
		this.#routesOfApp = routesOfApp;
	}

	addTo(api: Hono<PortalEnv>): void {
		api.get("/addresses", (context) => this.#get(context, api));
	}

	#get(context: Context<PortalEnv>, api: Hono<PortalEnv>): Response {
		const routes = new ListedRoutes(this.#routesOfApp());
		const known = { routes, routeTakes: this.#routeTakesOf(api) };
		const { pages, others } = this.#lines;
		return answer(context, {
			asOf: this.#clock.now(),
			pages: pages.filter((line) => routes.has(pageRoute(line))).map(pageOf),
			api: this.#lines.api
				.map((group) => groupOf(group, known))
				.filter(({ addresses }) => addresses.length > 0),
			others: addressesOf(others, known),
			noLine: routes.notIn(this.#namedRoutes()).map(noLineOf),
		});
	}

	// Worked out at the first answer, when every address is in the table,
	// and kept: the schemas do not change while the portal runs. Read from
	// the API's own table, since the app it is mounted in wraps its routes
	// and loses what their steps name.
	#routeTakesOf(api: Hono<PortalEnv>): RouteTakes {
		this.#routeTakes ??= new RouteTakes(api.routes);
		return this.#routeTakes;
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

// The routes of the whole app, and what the API's own take.
type KnownRoutes = {
	readonly routes: ListedRoutes;
	readonly routeTakes: RouteTakes;
};

function groupOf({ group, lines }: GroupLines, known: KnownRoutes) {
	return { group, addresses: addressesOf(lines, known) };
}

function addressesOf(
	lines: readonly AddressLine[],
	{ routes, routeTakes }: KnownRoutes,
) {
	return lines
		.filter((line) => routes.has(line))
		.map((line) => addressLineOf(line, routeTakes.findTakes(line)));
}

// A needsQuery or a takes left out is left out of the JSON too.
function addressLineOf(
	{ method, path, what, needsQuery }: AddressLine,
	takes: Takes | undefined,
) {
	return { method, address: addressOf(path), what, needsQuery, takes };
}

function noLineOf({ method, path }: ListedRoute) {
	return { method, address: addressOf(path) };
}
