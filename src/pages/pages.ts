import type { ActivityAnswer } from "./activity-answer.ts";
import type { ProjectIdentity } from "./activity-head.ts";
import { ActivityView } from "./activity-view.ts";
import type { AddressesAnswer } from "./addresses-answer.ts";
import type { AllProjectsActivityAnswer } from "./all-projects-activity-answer.ts";
import { AllProjectsActivityView } from "./all-projects-activity-view.ts";
import type { EpicAnswer, EpicsAnswer } from "./epic-answer.ts";
import { epicView } from "./epic-view.ts";
import { EPIC, type GroupKind, SLICE } from "./group-kind.ts";
import { projectLinkLine } from "./head-lines.ts";
import type { HelpAnswer } from "./help-answer.ts";
import { helpUnreadablePage } from "./help-unreadable-page.ts";
import { HelpView } from "./help-view.ts";
import { type Html, html } from "./html.ts";
import type { ItemAnswer } from "./item-answer.ts";
import { ItemView } from "./item-view.ts";
import { noSuchAddressPage } from "./no-such-address-page.ts";
import { noSuchPeriodPage } from "./no-such-period-page.ts";
import { framedPage } from "./page-frame.ts";
import type { ProjectChoice } from "./pages-and-api-head.ts";
import { PagesAndApiView } from "./pages-and-api-view.ts";
import { rowOnlyHead } from "./pages-row.ts";
import type { ProjectAnswer } from "./project-answer.ts";
import {
	activityPath,
	allProjectsActivityPath,
	epicsPath,
	helpPagePath,
	itemPath,
	projectPath,
	retrospectivePath,
	retrospectivePeriodsPath,
	retrospectivesPath,
	searchPath,
	sessionPath,
	sessionsPath,
	slicePath,
	slicesPath,
	timelinePath,
	totalsPath,
	worktreesPath,
} from "./project-paths.ts";
import { ProjectView } from "./project-view.ts";
import { ProjectsView } from "./projects-view.ts";
import { findPeriod } from "./quality-period.ts";
import { QualityView } from "./quality-view.ts";
import type { RetrospectiveDetailAnswer } from "./retrospective-detail-answer.ts";
import type {
	RetrospectivePeriodAnswer,
	RetrospectivePeriodsAnswer,
} from "./retrospective-periods-answer.ts";
import { RetrospectiveView } from "./retrospective-view.ts";
import type { RetrospectivesAnswer } from "./retrospectives-answer.ts";
import type { SearchAnswer } from "./search-answer.ts";
import type { SessionDetailAnswer } from "./session-answer.ts";
import { SessionView } from "./session-view.ts";
import type { SessionsAnswer } from "./sessions-answer.ts";
import { SessionsView } from "./sessions-view.ts";
import type { SliceAnswer, SlicesAnswer } from "./slice-answer.ts";
import { sliceView } from "./slice-view.ts";
import type { StandingsAnswer } from "./standings-answer.ts";
import type { TimelineAnswer } from "./timeline-answer.ts";
import { timelineChoiceOf } from "./timeline-choice.ts";
import type { TotalsAnswer } from "./totals-answer.ts";
import type { WorktreesAnswer } from "./worktrees-answer.ts";
import { WorktreesView } from "./worktrees-view.ts";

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
	readonly render: (body: unknown) => Html | Promise<Html>;
	readonly renderUnknown: () => Html;
};

// How the page of a thing with a number is made, and where its answer is.
type NumberedPage = {
	readonly thing: string;
	readonly pathOf: (project: string, number: string) => string;
	readonly render: OneThingPage["render"];
};

const STANDINGS_PATH = "/standings";
const PROJECTS_PATH = "/projects";
const ADDRESSES_PATH = "/addresses";

const FOUND = 200;
const NOT_FOUND = 404;
const BAD_REQUEST = 400;
const FAULT = 500;

// The API's own rule for a search text that has a word.
const HAS_A_WORD = /\S/;

// The API's own rule for the number of a thing: a whole number from 1 that
// a number can hold exactly.
const WHOLE_NUMBER_FROM_ONE = /^[1-9][0-9]*$/;

function isNumberOfAThing(text: string): boolean {
	return WHOLE_NUMBER_FROM_ONE.test(text) && Number.isSafeInteger(Number(text));
}

// The portal's pages, each made from what its REST address answers.
export class Pages {
	readonly #api: RestApi;
	readonly #timeZone: string;

	// Times are shown as clock times of the given time zone.
	constructor(api: RestApi, timeZone: string) {
		this.#api = api;
		this.#timeZone = timeZone;
	}

	// Every project, the portal's first page.
	async serveProjects(): Promise<Response> {
		const answer = (await this.#readFound(STANDINGS_PATH)) as StandingsAnswer;
		return pageResponse(
			new ProjectsView(answer, this.#timeZone).render(),
			FOUND,
		);
	}

	// The refusal is the line the door makes. The page reads no address: the
	// API answers at many paths that no page has.
	serveNoAddress(refusal: string): Response {
		return pageResponse(noSuchAddressPage(refusal), NOT_FOUND);
	}

	// The search is the address's `search`, as given. Without a word in it the
	// page does not search: the search address refuses such a text.
	async serveProject(project: string, search = ""): Promise<Response> {
		const read = await this.#read(projectPath(project));
		if (!read.found) {
			return pageResponse(unknownProjectPage(read.body.refusal), NOT_FOUND);
		}
		const answer = read.body as ProjectAnswer;
		const text = HAS_A_WORD.test(search) ? search : "";
		const searched =
			text === "" ? undefined : await this.#search(project, text);
		const view = new ProjectView(answer, this.#timeZone, {
			text,
			answer: searched,
		});
		return pageResponse(view.render(), FOUND);
	}

	// The project is known by now, so its search is found.
	async #search(project: string, text: string): Promise<SearchAnswer> {
		const read = await this.#read(searchPath(project, text));
		return read.body as SearchAnswer;
	}

	// The minutes and the models are the address's, as text. A `minutes` that is
	// no window is the default window, and no refusal: the human keeps this page
	// open.
	async serveActivity(
		project: string,
		minutes?: string,
		models?: string,
	): Promise<Response> {
		const read = await this.#read(activityPath(project));
		if (!read.found) {
			return pageResponse(unknownProjectPage(read.body.refusal), NOT_FOUND);
		}
		const chosen = timelineChoiceOf(minutes, models);
		const activity = read.body as ActivityAnswer;
		const timeline = await this.#readTimeline(project, chosen.minutes);
		const identity = await this.#getIdentity(project);
		const view = new ActivityView(
			identity,
			{ activity, timeline, chosen },
			this.#timeZone,
		);
		return pageResponse(view.render(), FOUND);
	}

	// The minutes and the models are the address's, as text, read as on a
	// project's Activity page.
	async serveAllProjectsActivity(
		minutes?: string,
		models?: string,
	): Promise<Response> {
		const chosen = timelineChoiceOf(minutes, models);
		const path = allProjectsActivityPath(chosen.minutes);
		const answer = (await this.#readFound(path)) as AllProjectsActivityAnswer;
		const view = new AllProjectsActivityView(answer, chosen, this.#timeZone);
		return pageResponse(view.render(), FOUND);
	}

	// The project is known by now, so its timeline is found.
	async #readTimeline(
		project: string,
		minutes: string,
	): Promise<TimelineAnswer> {
		const path = timelinePath(project, minutes);
		return (await this.#readFound(path)) as TimelineAnswer;
	}

	// The Activity page's head names the project, which only the list of
	// projects answers. The project is known by now, so it is in the list.
	async #getIdentity(project: string): Promise<ProjectIdentity> {
		const projects = await this.#readProjects();
		const identity = projects.find(({ key }) => key === project);
		if (identity === undefined) {
			throw new Error(`The list of projects has no project ${project}.`);
		}
		return identity;
	}

	// In the order they were created.
	async #readProjects(): Promise<readonly ProjectIdentity[]> {
		const { projects } = (await this.#readFound(PROJECTS_PATH)) as {
			readonly projects: readonly ProjectIdentity[];
		};
		return projects;
	}

	// The period is the address's `days`, as text. A `days` that is no period is
	// refused here, before anything is read: the REST address refuses it with
	// 400, which #read takes for a fault of the portal.
	async serveQuality(project: string, days?: string): Promise<Response> {
		const period = findPeriod(days);
		if (period === undefined) {
			return pageResponse(noSuchPeriodPage(project), BAD_REQUEST);
		}
		const read = await this.#read(totalsPath(project, period.days));
		if (!read.found) {
			return pageResponse(unknownProjectPage(read.body.refusal), NOT_FOUND);
		}
		const answer = read.body as TotalsAnswer;
		const retrospectives = await this.#readRetrospectives(project);
		const periods = await this.#readPeriods(project);
		const identity = await this.#getIdentity(project);
		const view = new QualityView(
			{ project: identity, period, answer, retrospectives, periods },
			this.#timeZone,
		);
		return pageResponse(view.render(), FOUND);
	}

	async serveWorktrees(project: string): Promise<Response> {
		const read = await this.#read(worktreesPath(project));
		if (!read.found) {
			return pageResponse(unknownProjectPage(read.body.refusal), NOT_FOUND);
		}
		const answer = read.body as WorktreesAnswer;
		const identity = await this.#getIdentity(project);
		const view = new WorktreesView(identity, answer, this.#timeZone);
		return pageResponse(view.render(), FOUND);
	}

	async serveSessions(project: string): Promise<Response> {
		const read = await this.#read(sessionsPath(project));
		if (!read.found) {
			return pageResponse(unknownProjectPage(read.body.refusal), NOT_FOUND);
		}
		const answer = read.body as SessionsAnswer;
		return pageResponse(
			new SessionsView(answer, this.#timeZone).render(),
			FOUND,
		);
	}

	// The project is the address's `project`, as given: its links open that
	// project's answers. With none, or an empty one, they open those of the
	// project created first.
	async servePagesAndApi(project = ""): Promise<Response> {
		const choice = await this.#readChoice(project);
		if (choice.chosen === undefined && project !== "") {
			return this.#refuseUnknownProject(project);
		}
		const answer = (await this.#readFound(ADDRESSES_PATH)) as AddressesAnswer;
		const view = new PagesAndApiView(answer, choice, this.#timeZone);
		return pageResponse(view.render(), FOUND);
	}

	// The name is the address's `page`, as given. The API is read first: a name
	// that is none of the list is an address that is not there, with the line
	// the door made for the page's own address; a doc that cannot be read is
	// the head and the refusal.
	async serveHelp(name: string, refusalIfNone: string): Promise<Response> {
		const path = helpPagePath(name);
		const response = await this.#api.request(path);
		const body = await response.json();
		if (response.status === FOUND) {
			return pageResponse(new HelpView(body as HelpAnswer).render(), FOUND);
		}
		if (response.status === NOT_FOUND) {
			return this.serveNoAddress(refusalIfNone);
		}
		if (response.status === FAULT) {
			return pageResponse(helpUnreadablePage(body.refusal), FAULT);
		}
		throw new Error(
			`The REST API answered ${path} with ${response.status}: ${body.refusal}`,
		);
	}

	async #readChoice(project: string): Promise<ProjectChoice> {
		const projects = await this.#readProjects();
		const chosen =
			project === ""
				? projects[0]
				: projects.find(({ key }) => key === project);
		return { chosen, projects };
	}

	// A key that no project has is refused as on every other page, with the
	// line the project's own address answers.
	async #refuseUnknownProject(project: string): Promise<Response> {
		const read = await this.#read(projectPath(project));
		if (read.found) {
			throw new Error(
				`The list of projects has no project ${project}, which ${projectPath(project)} answers.`,
			);
		}
		return pageResponse(unknownProjectPage(read.body.refusal), NOT_FOUND);
	}

	// The project is known by now, so its retrospectives are found.
	async #readRetrospectives(project: string): Promise<RetrospectivesAnswer> {
		const path = retrospectivesPath(project);
		return (await this.#readFound(path)) as RetrospectivesAnswer;
	}

	// The project is known by now, so its periods are found.
	async #readPeriods(
		project: string,
	): Promise<readonly RetrospectivePeriodAnswer[]> {
		const path = retrospectivePeriodsPath(project);
		const answer = (await this.#readFound(path)) as RetrospectivePeriodsAnswer;
		return answer.periods;
	}

	// The number is the address's, as text.
	async serveRetrospective(project: string, number: string): Promise<Response> {
		return this.#serveNumbered(project, number, {
			thing: "retrospective",
			pathOf: retrospectivePath,
			render: async (body) => {
				const identity = await this.#getIdentity(project);
				const answer = body as RetrospectiveDetailAnswer;
				return new RetrospectiveView(identity, answer, this.#timeZone).render();
			},
		});
	}

	// The number is the address's, as text.
	async serveSession(project: string, number: string): Promise<Response> {
		return this.#serveNumbered(project, number, {
			thing: "session",
			pathOf: sessionPath,
			render: async (body) => {
				const identity = await this.#getIdentity(project);
				const answer = body as SessionDetailAnswer;
				return new SessionView(identity, answer, this.#timeZone).render();
			},
		});
	}

	// A number that is no whole number from 1 names no thing, and the API is not
	// asked for it: it would refuse the number with 400, which #read takes for a
	// fault of the portal.
	async #serveNumbered(
		project: string,
		number: string,
		{ thing, pathOf, render }: NumberedPage,
	): Promise<Response> {
		const renderUnknown = () =>
			unknownInProjectPage(project, {
				thing,
				line: `Project ${project} has no ${thing} ${number}.`,
			});
		if (!isNumberOfAThing(number)) {
			const read = await this.#read(projectPath(project));
			const page = read.found
				? renderUnknown()
				: unknownProjectPage(read.body.refusal);
			return pageResponse(page, NOT_FOUND);
		}
		return this.#serveOneThing(pathOf(project, number), {
			render,
			renderUnknown,
		});
	}

	async serveItem(project: string, item: string): Promise<Response> {
		return this.#serveOneThing(itemPath(project, item), {
			render: async (body) => {
				const identity = await this.#getIdentity(project);
				return new ItemView(
					identity,
					body as ItemAnswer,
					this.#timeZone,
				).render();
			},
			renderUnknown: () =>
				unknownInProjectPage(project, {
					thing: "work item",
					line: `There is no work item ${item} in the project ${project}.`,
				}),
		});
	}

	async serveSlice(project: string, slice: string): Promise<Response> {
		return this.#serveOneThing(slicePath(project, slice), {
			render: async (body) => {
				const identity = await this.#getIdentity(project);
				const all = await this.#readSlices(project);
				const answer = body as SliceAnswer;
				return sliceView(identity, { answer, all }, this.#timeZone).render();
			},
			renderUnknown: () => unknownGroupPage(project, SLICE, slice),
		});
	}

	// The project is known by now, so its slices are found.
	async #readSlices(project: string): Promise<SlicesAnswer> {
		const read = await this.#read(slicesPath(project));
		return read.body as SlicesAnswer;
	}

	// The number is the address's, as text.
	async serveEpic(project: string, number: string): Promise<Response> {
		return this.#serveOneThing(EPIC.pathOf(project, number), {
			render: async (body) => {
				const identity = await this.#getIdentity(project);
				const all = await this.#readEpics(project);
				const answer = body as EpicAnswer;
				return epicView(identity, { answer, all }, this.#timeZone).render();
			},
			renderUnknown: () => unknownGroupPage(project, EPIC, number),
		});
	}

	// The project is known by now, so its epics are found.
	async #readEpics(project: string): Promise<EpicsAnswer> {
		const read = await this.#read(epicsPath(project));
		return read.body as EpicsAnswer;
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
		return pageResponse(await render(read.body), FOUND);
	}

	// For an address that is always found: any other answer is a fault of the
	// portal.
	async #readFound(path: string): Promise<unknown> {
		const read = await this.#read(path);
		if (!read.found) {
			throw new Error(
				`The REST API answered ${path} with ${NOT_FOUND}: ${read.body.refusal}`,
			);
		}
		return read.body;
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
		main: html`${rowOnlyHead({ marked: "none" })}
<h1>No such project</h1>
<p>${refusal}</p>`,
	});
}

// The page of a thing the project does not have, such as a work item, a
// slice or an epic: what it is, and the one line that says so.
function unknownInProjectPage(
	project: string,
	{ thing, line }: { readonly thing: string; readonly line: string },
): Html {
	return framedPage({
		title: `No such ${thing}`,
		main: html`${rowOnlyHead({ project, marked: "none" })}
${projectLinkLine(project)}
<h1>No such ${thing}</h1>
<p>${line}</p>`,
	});
}

function unknownGroupPage(
	project: string,
	kind: GroupKind,
	number: string,
): Html {
	return unknownInProjectPage(project, {
		thing: kind.word,
		line: `Project ${project} has no ${kind.word} ${number}.`,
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
