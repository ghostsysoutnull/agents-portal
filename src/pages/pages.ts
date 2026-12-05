import type { ActivityAnswer } from "./activity-answer.ts";
import { ActivityView } from "./activity-view.ts";
import { projectLinkLine } from "./head-lines.ts";
import { type Html, html } from "./html.ts";
import type { ItemAnswer } from "./item-answer.ts";
import { ItemView } from "./item-view.ts";
import { framedPage } from "./page-frame.ts";
import type { ProjectAnswer } from "./project-answer.ts";
import {
	activityPath,
	itemPath,
	projectPath,
	slicePath,
} from "./project-paths.ts";
import { ProjectView } from "./project-view.ts";
import type { SliceAnswer } from "./slice-answer.ts";
import { SliceView } from "./slice-view.ts";

// The REST API, called inside the process.
export type RestApi = {
	request(path: string): Response | Promise<Response>;
};

// What a REST address answered: found, or refused as not found. The answer
// to a refusal for a project that does not exist lists the projects.
type Read =
	| { readonly found: true; readonly body: unknown }
	| {
			readonly found: false;
			readonly body: { readonly refusal: string; readonly projects?: unknown };
	  };

// How the page of one thing is made from its answer, and the page of a thing
// the project does not have.
type OneThingPage = {
	readonly render: (body: unknown) => Html;
	readonly renderUnknown: () => Html;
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

	async serveProject(project: string): Promise<Response> {
		const read = await this.#read(projectPath(project));
		if (!read.found) {
			return pageResponse(unknownProjectPage(read.body.refusal), NOT_FOUND);
		}
		const answer = read.body as ProjectAnswer;
		return pageResponse(
			new ProjectView(answer, this.#timeZone).render(),
			FOUND,
		);
	}

	async serveActivity(project: string): Promise<Response> {
		const read = await this.#read(activityPath(project));
		if (!read.found) {
			return pageResponse(unknownProjectPage(read.body.refusal), NOT_FOUND);
		}
		const answer = read.body as ActivityAnswer;
		const view = new ActivityView(project, answer, this.#timeZone);
		return pageResponse(view.render(), FOUND);
	}

	async serveItem(project: string, item: string): Promise<Response> {
		return this.#serveOneThing(itemPath(project, item), {
			render: (body) =>
				new ItemView(project, body as ItemAnswer, this.#timeZone).render(),
			renderUnknown: () =>
				unknownInProjectPage(project, {
					thing: "work item",
					line: `There is no work item ${item} in the project ${project}.`,
				}),
		});
	}

	async serveSlice(project: string, slice: string): Promise<Response> {
		return this.#serveOneThing(slicePath(project, slice), {
			render: (body) =>
				new SliceView(project, body as SliceAnswer, this.#timeZone).render(),
			renderUnknown: () =>
				unknownInProjectPage(project, {
					thing: "slice",
					line: `Project ${project} has no slice ${slice}.`,
				}),
		});
	}

	// The page of one thing of a project. A refusal that lists the projects is
	// of a project that does not exist; any other is of the thing.
	async #serveOneThing(
		path: string,
		{ render, renderUnknown }: OneThingPage,
	): Promise<Response> {
		const read = await this.#read(path);
		if (!read.found) {
			const page =
				read.body.projects === undefined
					? renderUnknown()
					: unknownProjectPage(read.body.refusal);
			return pageResponse(page, NOT_FOUND);
		}
		return pageResponse(render(read.body), FOUND);
	}

	// Any answer but found and not found is a fault of the portal.
	async #read(path: string): Promise<Read> {
		const response = await this.#api.request(path);
		const body = await response.json();
		if (response.status === NOT_FOUND) {
			return { found: false, body };
		}
		if (!response.ok) {
			throw new Error(
				`The REST API answered ${path} with ${response.status}: ${body.refusal}`,
			);
		}
		return { found: true, body };
	}
}

function unknownProjectPage(refusal: string): Html {
	return framedPage({
		title: "No such project",
		main: html`<h1>No such project</h1>
<p>${refusal}</p>`,
	});
}

// The page of a thing the project does not have, such as a work item or a
// slice: what it is, and the one line that says so.
function unknownInProjectPage(
	project: string,
	{ thing, line }: { readonly thing: string; readonly line: string },
): Html {
	return framedPage({
		title: `No such ${thing}`,
		main: html`${projectLinkLine(project)}
<h1>No such ${thing}</h1>
<p>${line}</p>`,
	});
}

// A page shows the state at the moment it was loaded, and the Activity page
// asks for itself again, so no cache may keep it.
function pageResponse(page: Html, status: number): Response {
	return new Response(page.toString(), {
		status,
		headers: {
			"content-type": "text/html; charset=utf-8",
			"cache-control": "no-store",
		},
	});
}
