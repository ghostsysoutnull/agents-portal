import { sum } from "../sum.ts";
import type { ProjectIdentity } from "./activity-head.ts";
import type { AddressesAnswer } from "./addresses-answer.ts";
import { asOfClock } from "./as-of-clock.ts";
import { type Html, html } from "./html.ts";
import { joinedHtml } from "./joined-html.ts";
import { pagesRow } from "./pages-row.ts";
import {
	ADDRESSES_ADDRESS,
	pagesAndApiPath,
	projectPath,
} from "./project-paths.ts";
import type { TimeText } from "./time-text.ts";
import { countText } from "./tokens-figure.ts";

export const PAGES_AND_API = "Pages and API";

// The projects of the portal, and the one whose answers the links open; none
// on a portal with no project.
export type ProjectChoice = {
	readonly chosen?: ProjectIdentity;
	readonly projects: readonly ProjectIdentity[];
};

// The head of the page of pages and API, which stays at the top of the
// window: the row of links, the heading, the counts and the link to the page
// as JSON; on the right when the page was loaded and the project the links
// open the answers for.
export function pagesAndApiHead(
	times: TimeText,
	answer: AddressesAnswer,
	choice: ProjectChoice,
): Html {
	return html`<header class="page-head project-head">
${pagesRow({ marked: "pages-and-api" })}
<div class="title">
<h1>${PAGES_AND_API}</h1>
<div class="muted small"><p>${countsSentence(answer)}${asJsonLink()}</p></div>
</div>
<div class="status">
${asOfClock(times, answer.asOf)}
${chosenLine(choice)}
</div>
</header>`;
}

// Such as "11 pages, 66 addresses of the API and 3 more.", with ", and 2
// with no line yet." when some have none.
function countsSentence(answer: AddressesAnswer): string {
	const { pages, others, noLine } = answer;
	const counts = `${counted(pages.length, "page", "pages")}, ${counted(apiCountOf(answer), "address of the API", "addresses of the API")} and ${countText(others.length)} more`;
	return noLine.length === 0
		? `${counts}.`
		: `${counts}, and ${countText(noLine.length)} with no line yet.`;
}

function asJsonLink(): Html {
	return html` <span class="muted">·</span> <a href="${ADDRESSES_ADDRESS}">This page as JSON</a>`;
}

export function apiCountOf({ api }: AddressesAnswer): number {
	return sum(api.map(({ addresses }) => addresses.length));
}

function counted(count: number, one: string, many: string): string {
	return `${countText(count)} ${count === 1 ? one : many}`;
}

function chosenLine({ chosen, projects }: ProjectChoice): Html {
	if (chosen === undefined) {
		return html``;
	}
	const { key, name } = chosen;
	const others = projects.filter((project) => project.key !== key);
	return html`<p class="for-project"><span class="muted">The links open the answers for</span> <strong><a href="${projectPath(key)}">${name}</a></strong> <span class="key">${key}</span>${choicesOf(others)}</p>`;
}

// The other projects, each a link that chooses it. Here a project's name does
// not lead to its own page.
function choicesOf(others: readonly ProjectIdentity[]): Html {
	if (others.length === 0) {
		return html``;
	}
	const links = others.map(
		({ key, name }) => html`<a href="${pagesAndApiPath(key)}">${name}</a>`,
	);
	const between = html`<span class="muted"> · </span>`;
	return html` <span class="muted">· or for</span> ${joinedHtml(links, between)}`;
}
