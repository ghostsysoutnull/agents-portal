import { type Html, html } from "./html.ts";
import {
	ALL_PROJECTS_ACTIVITY_PATH,
	activityPath,
	HELP_ADDRESS,
	pagesAndApiPath,
	projectPath,
	totalsPath,
	worktreesPath,
} from "./project-paths.ts";

// The page a row of links stands on, which is marked in it and is no link.
export type MarkedPage =
	| "all-projects"
	| "all-projects-activity"
	| "project"
	| "activity"
	| "quality"
	| "worktrees"
	| "pages-and-api"
	| "help"
	| "none";

type PagesRowPlace = {
	// The key of the project the page is of; none on a page of no project.
	readonly project?: string;
	readonly marked: MarkedPage;
};

type PageLink = {
	readonly page: MarkedPage;
	readonly text: string;
	readonly address: string;
};

const ALL_PROJECTS_ADDRESS = "/";

// The portal's public site, on GitHub Pages: what the portal is and does.
export const PUBLIC_SITE_ADDRESS =
	"https://ghostsysoutnull.github.io/agents-portal/";

// The row's very last link, after "Help": the public site, in a new tab, its arrow saying that it leaves the portal.
const ABOUT = html`<a class="about" href="${PUBLIC_SITE_ADDRESS}" target="_blank" rel="noopener">About ↗</a>`;

// The row of links to the other pages, the first thing in a page's head: "All
// projects" first, then "Activity of all projects", and "Pages and API", "Help" and "About" last, at the row's
// right end; on a page of a project, the project's pages between them, after a thin
// line.
export function pagesRow({ project, marked }: PagesRowPlace): Html {
	const allProjects = pageLink(marked, {
		page: "all-projects",
		text: "All projects",
		address: ALL_PROJECTS_ADDRESS,
	});
	const allActivity = pageLink(marked, {
		page: "all-projects-activity",
		text: "Activity of all projects",
		address: ALL_PROJECTS_ACTIVITY_PATH,
	});
	const pagesAndApi = pageLink(marked, {
		page: "pages-and-api",
		text: "Pages and API",
		address: pagesAndApiPath(project),
	});
	const help = pageLink(marked, {
		page: "help",
		text: "Help",
		address: HELP_ADDRESS,
	});
	if (project === undefined) {
		return html`<nav class="pages" aria-label="Pages">${allProjects}${allActivity}${pagesAndApi}${help}${ABOUT}</nav>`;
	}
	const links = projectLinks(project).map((link) => pageLink(marked, link));
	return html`<nav class="pages" aria-label="Pages">${allProjects}${allActivity}<span class="bar"></span>${links}${pagesAndApi}${help}${ABOUT}</nav>`;
}

// A head that holds the row alone, for a page that has no head of its own.
export function rowOnlyHead(place: PagesRowPlace): Html {
	return html`<header class="page-head">${pagesRow(place)}</header>`;
}

function projectLinks(project: string): readonly PageLink[] {
	return [
		{ page: "project", text: "Project", address: projectPath(project) },
		{ page: "activity", text: "Activity", address: activityPath(project) },
		{ page: "quality", text: "Quality", address: totalsPath(project) },
		{ page: "worktrees", text: "Worktrees", address: worktreesPath(project) },
	];
}

function pageLink(marked: MarkedPage, { page, text, address }: PageLink): Html {
	return page === marked
		? html`<span class="here" aria-current="page">${text}</span>`
		: html`<a href="${address}">${text}</a>`;
}
