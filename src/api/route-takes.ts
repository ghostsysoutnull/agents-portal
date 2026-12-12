import { API_MOUNT } from "./api-mount.ts";
import { keyOf, type ListedRoute, type Route } from "./listed-routes.ts";
import { findNamedInput } from "./named-input.ts";
import { type Takes, takesOf } from "./taken-input.ts";

// A route of the API's own table, with the handler it runs.
export type HandledRoute = Route & { readonly handler: unknown };

// What each address of the API takes, as the steps at its routes name it,
// worked out when it is built. The API's own table has its paths without
// where it is mounted, which the lines have.
export class RouteTakes {
	readonly #takes: ReadonlyMap<string, Takes>;

	constructor(apiRoutes: readonly HandledRoute[]) {
		this.#takes = new Map(
			apiRoutes.flatMap(({ method, path, handler }) => {
				const named = findNamedInput(handler);
				return named === undefined
					? []
					: [[keyOf({ method, path: `${API_MOUNT}${path}` }), takesOf(named)]];
			}),
		);
	}

	// By its method and its path as the lines have them, /api included.
	findTakes(route: ListedRoute): Takes | undefined {
		return this.#takes.get(keyOf(route));
	}
}
