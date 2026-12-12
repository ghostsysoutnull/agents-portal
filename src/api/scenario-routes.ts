import type { AddressMethod } from "./address-lines.ts";
import type { ListedRoute } from "./listed-routes.ts";

// A call by its method and its address with every part filled, /api
// included, such as /api/projects/AP/items/AP-1/claim.
export type FilledAddress = {
	readonly method: AddressMethod;
	readonly address: string;
};

const PART_TO_FILL = ":";

// Finds the route of a line that an address with every part filled was
// called at. Where two fit, as /retrospectives/periods fits
// /retrospectives/:retrospective too, the one with fewer parts to fill is
// the route: the scenario fills no part with the name of another route.
export class ScenarioRoutes {
	readonly #routes: readonly ListedRoute[];

	constructor(routes: readonly ListedRoute[]) {
		this.#routes = routes;
	}

	findRoute({ method, address }: FilledAddress): ListedRoute | undefined {
		const parts = address.split("/");
		const fitting = this.#routes.filter(
			(route) => route.method === method && fits(route.path, parts),
		);
		return fitting.sort(byPartsToFill)[0];
	}
}

function fits(path: string, filledParts: readonly string[]): boolean {
	const parts = path.split("/");
	return (
		parts.length === filledParts.length &&
		parts.every(
			(part, index) =>
				part.startsWith(PART_TO_FILL) || part === filledParts[index],
		)
	);
}

function byPartsToFill(first: ListedRoute, second: ListedRoute): number {
	return partsToFillOf(first) - partsToFillOf(second);
}

function partsToFillOf({ path }: ListedRoute): number {
	return path.split("/").filter((part) => part.startsWith(PART_TO_FILL)).length;
}
