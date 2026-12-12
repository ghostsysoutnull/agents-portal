import type { Context, Hono } from "hono";
import type {
	AddressLine,
	AddressLines,
	GroupLines,
	PageLine,
} from "./address-lines.ts";
import { answer } from "./came-back.ts";
import type { SampleAnswersSource } from "./kept-sample-answers.ts";
import {
	addressOf,
	type ListedRoute,
	ListedRoutes,
	type Route,
} from "./listed-routes.ts";
import type { PortalEnv } from "./portal-env.ts";
import { RouteTakes } from "./route-takes.ts";
import type { SampleAnswers } from "./sample-answers.ts";

// The whole app's table of routes, pages included, read at the moment of the
// answer: the app is put together after the API.
export type RoutesOfApp = () => readonly Route[];

type AddressesSetup = {
	readonly clock: { now(): Temporal.Instant };
	readonly lines: AddressLines;
	readonly routesOfApp: RoutesOfApp;
	readonly samples: SampleAnswersSource;
};

const PAGE_METHOD = "GET";

// Every address the portal answers at, each with its line, in the order of
// the table of lines; a route with no line is listed apart, and a line with
// no route is left out. An address of the API has what it takes, and the
// sample the scenario sent it and its answer.
export class AddressesAddress {
	readonly #clock: AddressesSetup["clock"];
	readonly #lines: AddressLines;
	readonly #routesOfApp: RoutesOfApp;
	readonly #samples: SampleAnswersSource;
	#routeTakes: RouteTakes | undefined;

	constructor({ clock, lines, routesOfApp, samples }: AddressesSetup) {
		this.#clock = clock;
		this.#lines = lines;
		this.#routesOfApp = routesOfApp;
		this.#samples = samples;
	}

	addTo(api: Hono<PortalEnv>): void {
		api.get("/addresses", (context) => this.#get(context, api));
	}

	async #get(
		context: Context<PortalEnv>,
		api: Hono<PortalEnv>,
	): Promise<Response> {
		const routes = new ListedRoutes(this.#routesOfApp());
		const routeTakes = this.#routeTakesOf(api);
		const samples = await this.#samples.answersFor(routeTakes);
		const known = { routes, routeTakes, samples };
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

// The routes of the whole app, what the API's own take, and what the
// scenario sent them and they answered.
type KnownRoutes = {
	readonly routes: ListedRoutes;
	readonly routeTakes: RouteTakes;
	readonly samples: SampleAnswers;
};

function groupOf({ group, lines }: GroupLines, known: KnownRoutes) {
	return { group, addresses: addressesOf(lines, known) };
}

function addressesOf(lines: readonly AddressLine[], known: KnownRoutes) {
	return lines
		.filter((line) => known.routes.has(line))
		.map((line) => addressLineOf(line, known));
}

// A needsQuery, a takes, a sample or an answer left out is left out of the
// JSON too. An address the scenario did not call has the made query or body
// alone as its sample.
function addressLineOf(
	line: AddressLine,
	{ routeTakes, samples }: KnownRoutes,
) {
	const { method, path, what, needsQuery } = line;
	const called = samples.findCalled(line);
	return {
		method,
		address: addressOf(path),
		what,
		needsQuery,
		takes: routeTakes.findTakes(line),
		sample: called?.sample ?? routeTakes.findInputSample(line),
		answer: called?.answer,
	};
}

function noLineOf({ method, path }: ListedRoute) {
	return { method, address: addressOf(path) };
}
