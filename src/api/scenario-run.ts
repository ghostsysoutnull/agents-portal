import type { AddressMethod } from "./address-lines.ts";
import { keyOf, type ListedRoute } from "./listed-routes.ts";
import type { RouteTakes } from "./route-takes.ts";
import {
	type CalledSample,
	type SampleAnswer,
	SampleAnswers,
	type SentSample,
} from "./sample-answers.ts";
import type { SamplePortal } from "./sample-portal.ts";
import type { ScenarioCall } from "./scenario.ts";
import type { ScenarioRoutes } from "./scenario-routes.ts";
import type { InputSample } from "./taken-input.ts";

export type ScenarioRunSetup = {
	readonly portal: SamplePortal;
	readonly routes: ScenarioRoutes;
	// The made query and body of each address.
	readonly routeTakes: RouteTakes;
};

// Sends the calls of the scenario to the sample portal, in their order, and
// keeps the first call of each address and its answer.
export class ScenarioRun {
	readonly #portal: SamplePortal;
	readonly #routes: ScenarioRoutes;
	readonly #routeTakes: RouteTakes;

	constructor({ portal, routes, routeTakes }: ScenarioRunSetup) {
		this.#portal = portal;
		this.#routes = routes;
		this.#routeTakes = routeTakes;
	}

	// Stops before the next call once the signal is aborted.
	async run(
		calls: readonly ScenarioCall[],
		signal: AbortSignal,
	): Promise<SampleAnswers> {
		const called = new Map<string, CalledSample>();
		for (const call of calls) {
			signal.throwIfAborted();
			const route = this.#routes.findRoute(call);
			const sample = { address: call.address, ...this.#inputOf(call, route) };
			const answer = await this.#send(call.method, sample);
			if (route !== undefined && !called.has(keyOf(route))) {
				called.set(keyOf(route), { sample, answer });
			}
		}
		return new SampleAnswers(called);
	}

	// The call's own query or body, or else the made ones of its address.
	#inputOf(
		{ query, body }: ScenarioCall,
		route: ListedRoute | undefined,
	): InputSample {
		if (query !== undefined || body !== undefined) {
			return {
				...(query === undefined ? {} : { query }),
				...(body === undefined ? {} : { body }),
			};
		}
		const made = route && this.#routeTakes.findInputSample(route);
		return made ?? {};
	}

	async #send(
		method: AddressMethod,
		{ address, query, body }: SentSample,
	): Promise<SampleAnswer> {
		const search = query === undefined ? "" : `?${new URLSearchParams(query)}`;
		const response = await this.#portal.answer(
			`${address}${search}`,
			requestOf(method, body),
		);
		return answerOf(response.status, await response.text());
	}
}

// A write sends its body as JSON, as every caller of the portal does.
function requestOf(method: AddressMethod, body: unknown): RequestInit {
	if (method === "GET") {
		return { method };
	}
	return {
		method,
		headers: { "content-type": "application/json" },
		body: JSON.stringify(body),
	};
}

// The JSON, or the text of an answer that is no JSON.
function answerOf(status: number, text: string): SampleAnswer {
	try {
		return { status, body: JSON.parse(text) };
	} catch {
		return { status, text };
	}
}
