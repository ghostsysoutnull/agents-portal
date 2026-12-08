import type { Context, Hono } from "hono";
import type { PortalEnv } from "./portal-env.ts";
import type { SetupGuide } from "./setup-guide.ts";
import { SetupGuideUnreadableError } from "./setup-guide-unreadable-error.ts";

const FAULT = 500;

// Where an agent reads the guide to put a repository on the portal. It sits
// at the root beside the pages, as plain text, and reads nothing of the
// record.
export class SetupAddress {
	readonly #guide: SetupGuide;

	constructor(guide: SetupGuide) {
		this.#guide = guide;
	}

	addTo(app: Hono<PortalEnv>): void {
		app.get("/setup", (context) => this.#serve(context));
	}

	// The portal's error handler leaves a fault to the server, so an unread
	// guide is answered here, as a refusal that the door logs.
	async #serve(context: Context<PortalEnv>): Promise<Response> {
		try {
			return await this.#answerGuide(context);
		} catch (error) {
			if (!(error instanceof SetupGuideUnreadableError)) {
				throw error;
			}
			return context.json({ refusal: error.message }, FAULT);
		}
	}

	async #answerGuide(context: Context<PortalEnv>): Promise<Response> {
		return context.body(await this.#guide.read(), {
			headers: { "content-type": "text/plain; charset=utf-8" },
		});
	}
}
