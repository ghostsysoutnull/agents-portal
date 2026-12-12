import type { Context, Hono } from "hono";
import { answer } from "./came-back.ts";
import { HelpPageUnreadableError } from "./help-page-unreadable-error.ts";
import type { HelpPages } from "./help-pages.ts";
import type { PortalEnv } from "./portal-env.ts";

type HelpPageContext = Context<PortalEnv, "/help/:page">;

const FAULT = 500;
const REDIRECTED = 302;

// The help pages: the list and the text of each at the API, and the address
// that leads to the first. It reads no event of the record.
export class HelpAddress {
	readonly #helpPages: HelpPages;

	constructor(helpPages: HelpPages) {
		this.#helpPages = helpPages;
	}

	addTo(api: Hono<PortalEnv>): void {
		api.get("/help", (context) =>
			answer(context, { pages: this.#helpPages.list() }),
		);
		api.get("/help/:page", (context) => this.#serve(context));
	}

	// The page `/help` leads to the first help page of the list.
	addRedirectTo(app: Hono<PortalEnv>): void {
		app.get("/help", (context) => {
			return context.redirect(
				`/help/${this.#helpPages.first().name}`,
				REDIRECTED,
			);
		});
	}

	// The portal's error handler leaves a fault to the server, so a doc that
	// cannot be read is answered here, as a refusal that the door logs.
	async #serve(context: HelpPageContext): Promise<Response> {
		try {
			return await this.#answerPage(context);
		} catch (error) {
			if (!(error instanceof HelpPageUnreadableError)) {
				throw error;
			}
			return context.json({ refusal: error.message }, FAULT);
		}
	}

	// A name that is none of the list is an address that is not there.
	async #answerPage(context: HelpPageContext): Promise<Response> {
		const entry = this.#helpPages.findEntry(context.req.param("page"));
		if (entry === undefined) {
			return context.notFound();
		}
		const page = await this.#helpPages.read(entry);
		return answer(context, { page, pages: this.#helpPages.list() });
	}
}
