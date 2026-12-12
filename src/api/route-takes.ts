import { API_MOUNT } from "./api-mount.ts";
import { keyOf, type ListedRoute, type Route } from "./listed-routes.ts";
import { findNamedInput, type NamedInput } from "./named-input.ts";
import {
	type InputSample,
	inputSampleOf,
	type Takes,
	takesOf,
} from "./taken-input.ts";

// A route of the API's own table, with the handler it runs.
export type HandledRoute = Route & { readonly handler: unknown };

// What each address of the API takes, as the steps at its routes name it,
// and a sample made to fit it, worked out when it is built. The API's own
// table has its paths without where it is mounted, which the lines have.
export class RouteTakes {
	readonly #takes: ReadonlyMap<string, Takes>;
	readonly #inputSamples: ReadonlyMap<string, InputSample>;

	constructor(apiRoutes: readonly HandledRoute[]) {
		const named = namedByRoute(apiRoutes);
		this.#takes = new Map(named.map(([key, input]) => [key, takesOf(input)]));
		this.#inputSamples = new Map(
			named.map(([key, input]) => [key, inputSampleOf(input)]),
		);
	}

	// By its method and its path as the lines have them, /api included.
	findTakes(route: ListedRoute): Takes | undefined {
		return this.#takes.get(keyOf(route));
	}

	// The made query and body, for an address that takes either.
	findInputSample(route: ListedRoute): InputSample | undefined {
		return this.#inputSamples.get(keyOf(route));
	}
}

// What each route names, by its key.
function namedByRoute(
	apiRoutes: readonly HandledRoute[],
): readonly (readonly [string, NamedInput])[] {
	return apiRoutes.flatMap(({ method, path, handler }) => {
		const named = findNamedInput(handler);
		return named === undefined
			? []
			: [[keyOf({ method, path: `${API_MOUNT}${path}` }), named] as const];
	});
}
