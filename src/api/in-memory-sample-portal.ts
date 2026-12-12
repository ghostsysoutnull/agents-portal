import type { Hono } from "hono";
import type { PortalEnv } from "./portal-env.ts";
import type { SampleClock } from "./sample-clock.ts";
import type { SamplePortal } from "./sample-portal.ts";

// The host the sample portal answers at, which no request from outside has.
export const SAMPLE_HOST = "sample-portal.invalid";

export type InMemorySamplePortalSetup = {
	readonly app: Hono<PortalEnv>;
	readonly clock: SampleClock;
	// Closes the record in memory.
	readonly close: () => void;
};

// The sample portal's app, called directly without a port, whose clock moves
// on once each call is answered.
export class InMemorySamplePortal implements SamplePortal {
	readonly #app: Hono<PortalEnv>;
	readonly #clock: SampleClock;
	readonly #close: () => void;

	constructor({ app, clock, close }: InMemorySamplePortalSetup) {
		this.#app = app;
		this.#clock = clock;
		this.#close = close;
	}

	async answer(address: string, init: RequestInit): Promise<Response> {
		const response = await this.#app.request(
			`http://${SAMPLE_HOST}${address}`,
			init,
		);
		this.#clock.moveOn();
		return response;
	}

	close(): void {
		this.#close();
	}
}
