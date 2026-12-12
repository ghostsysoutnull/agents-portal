import type { TimelineChoice } from "./timeline-choice.ts";

// The paths of a project's REST addresses and of its pages. A page's address
// is its REST address without /api, so both are built here.
export function projectPath(project: string): string {
	return `/projects/${encodeURIComponent(project)}`;
}

export function activityPath(project: string): string {
	return `${projectPath(project)}/activity`;
}

// The REST address of the timeline, for the minutes as text.
export function timelinePath(project: string, minutes: string): string {
	return `${projectPath(project)}/timeline?minutes=${minutes}`;
}

// The Activity page with what the human chose on the timeline's switches.
export function activityPagePath(
	project: string,
	chosen: TimelineChoice,
): string {
	return withTimelineChoice(activityPath(project), chosen);
}

// The Activity page of all projects, and the address it is made from.
export const ALL_PROJECTS_ACTIVITY_PATH = "/activity";

// The REST address of the activity of all projects, for the minutes as text.
export function allProjectsActivityPath(minutes: string): string {
	return `${ALL_PROJECTS_ACTIVITY_PATH}?minutes=${minutes}`;
}

// The Activity page of all projects with what the human chose on the
// timeline's switches.
export function allProjectsActivityPagePath(chosen: TimelineChoice): string {
	return withTimelineChoice(ALL_PROJECTS_ACTIVITY_PATH, chosen);
}

// The models are written into the address only when they are hidden.
function withTimelineChoice(
	path: string,
	{ minutes, modelsHidden }: TimelineChoice,
): string {
	const withMinutes = `${path}?minutes=${minutes}`;
	return modelsHidden ? `${withMinutes}&models=hidden` : withMinutes;
}

// The Worktrees page, and the address it is made from.
export function worktreesPath(project: string): string {
	return `${projectPath(project)}/worktrees`;
}

// The API's address of a project's worktrees, at which the Worktrees page
// makes one.
export function worktreesAddress(project: string): string {
	return `/api${worktreesPath(project)}`;
}

// The API's address of one worktree, under which the Worktrees page brings it
// up to date and removes it.
export function worktreeAddress(project: string, name: string): string {
	return `${worktreesAddress(project)}/${encodeURIComponent(name)}`;
}

export function itemPath(project: string, item: string): string {
	return `${projectPath(project)}/items/${encodeURIComponent(item)}`;
}

export function slicesPath(project: string): string {
	return `${projectPath(project)}/slices`;
}

export function slicePath(project: string, slice: number | string): string {
	return `${projectPath(project)}/slices/${encodeURIComponent(slice)}`;
}

export function epicsPath(project: string): string {
	return `${projectPath(project)}/epics`;
}

export function epicPath(project: string, epic: number | string): string {
	return `${projectPath(project)}/epics/${encodeURIComponent(epic)}`;
}

// The API's search of a project, for a text as given.
export function searchPath(project: string, text: string): string {
	return `${projectPath(project)}/search?text=${encodeURIComponent(text)}`;
}

// The Quality page, and the totals it is made from. With no days, everything.
export function totalsPath(project: string, days?: string): string {
	const path = `${projectPath(project)}/totals`;
	return days === undefined ? path : `${path}?days=${days}`;
}

// The reading of a project's retrospectives and kinds of fault.
export function retrospectivesPath(project: string): string {
	return `${projectPath(project)}/retrospectives`;
}

// The work finished before the first retrospective and after each one.
export function retrospectivePeriodsPath(project: string): string {
	return `${retrospectivesPath(project)}/periods`;
}

// The Retrospective page, and the address it is made from.
export function retrospectivePath(
	project: string,
	retrospective: number | string,
): string {
	return `${retrospectivesPath(project)}/${encodeURIComponent(retrospective)}`;
}

// The API's address of a project's switch of Telegram, which a page's button
// calls. No page has an address of its own for it.
export function telegramSwitchAddress(project: string): string {
	return `/api${projectPath(project)}/telegram`;
}

// The API's address of a project's questions, which the Activity page's
// dialog answers at.
export function questionsAddress(project: string): string {
	return `/api${projectPath(project)}/questions`;
}

// The page of pages and API, one of the two pages whose address is not its
// REST address without /api.
export const PAGES_AND_API_ADDRESS = "/api";

// The page of pages and API, whose links open the answers of the given
// project; with none, of the project it chooses itself.
export function pagesAndApiPath(project?: string): string {
	return project === undefined
		? PAGES_AND_API_ADDRESS
		: `${PAGES_AND_API_ADDRESS}?project=${encodeURIComponent(project)}`;
}

// The first help page leads from this address, and the API answers at it too,
// under /api.
export const HELP_ADDRESS = "/help";

// The page of a help page, by the name that the list of help pages gives it,
// and the API's address that it is made from, without its /api.
export function helpPagePath(name: string): string {
	return `${HELP_ADDRESS}/${encodeURIComponent(name)}`;
}

// The answer the page of pages and API is made from.
export const ADDRESSES_ADDRESS = "/api/addresses";

// The Sessions page, and the address it is made from.
export function sessionsPath(project: string): string {
	return `${projectPath(project)}/sessions`;
}

// The Session page, and the address it is made from.
export function sessionPath(project: string, session: number | string): string {
	return `${sessionsPath(project)}/${encodeURIComponent(session)}`;
}
