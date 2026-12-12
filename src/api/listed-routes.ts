import type { AddressMethod } from "./address-lines.ts";

// A route of the app, as its table of routes has it.
export type Route = { readonly method: string; readonly path: string };

// A route that is an address, by its method and its path as the code has them.
export type ListedRoute = {
	readonly method: AddressMethod;
	readonly path: string;
};

// An address that answers every method, or a step before the addresses, has
// the method ALL, and is no address of its own.
const LISTED_METHODS: readonly string[] = ["GET", "POST"];

// A wildcard, or a part to fill with a pattern, such as :item{[0-9]+}, or
// that may be left out, such as :item?.
const PATTERN_OR_WILDCARD = /\*|:[^/]*[{?]/;

// A part to fill, such as :project, which the docs write as {project}.
const PART_IN_CODE = /:([\w-]+)/g;

// The routes of the app that are addresses, each once, also when the table
// of routes has one more than once, as it does for an address with a step of
// its own before it.
export class ListedRoutes {
	readonly #routes: ReadonlyMap<string, ListedRoute>;

	constructor(routes: readonly Route[]) {
		this.#routes = new Map(
			routes.filter(isListed).map((route) => [keyOf(route), route]),
		);
	}

	has(route: ListedRoute): boolean {
		return this.#routes.has(keyOf(route));
	}

	// Those that none of the given lines names, in the order of their paths
	// as the docs write them, and for one path GET before POST.
	notIn(named: readonly ListedRoute[]): readonly ListedRoute[] {
		const namedKeys = new Set(named.map(keyOf));
		return [...this.#routes.values()]
			.filter((route) => !namedKeys.has(keyOf(route)))
			.sort(byPathThenMethod);
	}
}

function isListed(route: Route): route is ListedRoute {
	return (
		LISTED_METHODS.includes(route.method) &&
		!PATTERN_OR_WILDCARD.test(route.path)
	);
}

// As the docs write an address: {project} where the code has :project.
export function addressOf(path: string): string {
	return path.replace(PART_IN_CODE, "{$1}");
}

// A route by its method and its path, such as GET /api/projects.
export function keyOf({ method, path }: Route): string {
	return `${method} ${path}`;
}

function byPathThenMethod(first: ListedRoute, second: ListedRoute): number {
	return (
		compareText(addressOf(first.path), addressOf(second.path)) ||
		compareText(first.method, second.method)
	);
}

function compareText(first: string, second: string): number {
	if (first === second) {
		return 0;
	}
	return first < second ? -1 : 1;
}
