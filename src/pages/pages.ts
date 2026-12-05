import type { ActivityAnswer } from "./activity-answer.ts";
import { ActivityView } from "./activity-view.ts";
import { type Html, html } from "./html.ts";
import { framedPage } from "./page-frame.ts";

// The REST API, called inside the process.
export type RestApi = {
	request(path: string): Response | Promise<Response>;
};

const FOUND = 200;
const NOT_FOUND = 404;

// The portal's pages, each made from what its REST address answers.
export class Pages {
	readonly #api: RestApi;
	readonly #timeZone: string;

	// Times are shown as clock times of the given time zone.
	constructor(api: RestApi, timeZone: string) {
		this.#api = api;
		this.#timeZone = timeZone;
	}

	async serveActivity(project: string): Promise<Response> {
		const path = `/projects/${encodeURIComponent(project)}/activity`;
		const response = await this.#api.request(path);
		const answer = await response.json();
		if (response.status === NOT_FOUND) {
			return pageResponse(unknownProjectPage(answer.refusal), NOT_FOUND);
		}
		if (!response.ok) {
			throw new Error(
				`The REST API answered ${path} with ${response.status}: ${answer.refusal}`,
			);
		}
		const view = new ActivityView(
			project,
			answer as ActivityAnswer,
			this.#timeZone,
		);
		return pageResponse(view.render(), FOUND);
	}
}

function unknownProjectPage(refusal: string): Html {
	return framedPage({
		title: "No such project",
		main: html`<h1>No such project</h1>
<p>${refusal}</p>`,
	});
}

// Asked for again by the page's self-update, so no cache may keep it.
function pageResponse(page: Html, status: number): Response {
	return new Response(page.toString(), {
		status,
		headers: {
			"content-type": "text/html; charset=utf-8",
			"cache-control": "no-store",
		},
	});
}
