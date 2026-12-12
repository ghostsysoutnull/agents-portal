import { keyOf, type ListedRoute } from "./listed-routes.ts";
import type { InputSample } from "./taken-input.ts";

// What a call of the scenario sent: the address with every part filled and
// no query, then its query or its body, each only when the address takes it.
export type SentSample = InputSample & { readonly address: string };

// What the sample portal answered: the JSON, or the text of an answer that
// is no JSON.
export type SampleAnswer =
	| { readonly status: number; readonly body: unknown }
	| { readonly status: number; readonly text: string };

// The first call of an address in the scenario, and what it answered.
export type CalledSample = {
	readonly sample: SentSample;
	readonly answer: SampleAnswer;
};

// The sample and the answer of each address the scenario called, by its
// route; none after a run that failed, or with no run at all.
export class SampleAnswers {
	readonly #byRoute: ReadonlyMap<string, CalledSample>;

	constructor(byRoute: ReadonlyMap<string, CalledSample>) {
		this.#byRoute = byRoute;
	}

	static none(): SampleAnswers {
		return new SampleAnswers(new Map());
	}

	findCalled(route: ListedRoute): CalledSample | undefined {
		return this.#byRoute.get(keyOf(route));
	}
}
